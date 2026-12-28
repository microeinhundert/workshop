import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Layer, Stream } from 'effect';

import { keptOpeningSettingLayer } from '#src/features/opening/api/kept-opening-setting.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * Opens a Launcher whose files are in the folder, does something with its setting, and closes it.
 */
const openedIn = <Value, Failure>(folder: string, effect: Effect.Effect<Value, Failure, OpeningSetting>) => {
  return effect.pipe(provideBuilt(Layer.provide(keptOpeningSettingLayer, Layer.succeed(LauncherFolder, folder))));
};

/**
 * Whether the Opening plays, as the Launcher has it now.
 */
const isPlayed = OpeningSetting.use(({ changes }) => {
  return Effect.flatMap(Stream.runHead(changes), Effect.fromOption);
});

/**
 * Turns the Opening on or off.
 */
const choose = (isChosen: boolean) => {
  return OpeningSetting.use((openingSetting) => {
    return openingSetting.choose(isChosen);
  });
};

layer(NodeServices.layer)('keptOpeningSettingLayer', (it) => {
  it.effect('plays the Opening until the person turns it off', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const before = yield* openedIn(folder, isPlayed);
      const after = yield* openedIn(folder, Effect.andThen(choose(false), isPlayed));

      assert.isTrue(before);
      assert.isFalse(after);
    });
  });

  it.effect('remembers the choice for the next start, in a folder nobody has made yet', () => {
    return Effect.gen(function* () {
      const folder = `${yield* temporaryDirectory()}/Perihelion`;

      yield* openedIn(folder, choose(false));

      const off = yield* openedIn(folder, isPlayed);

      yield* openedIn(folder, choose(true));

      const on = yield* openedIn(folder, isPlayed);

      assert.isFalse(off);
      assert.isTrue(on);
    });
  });

  it.effect.each([
    {
      text: 'off',
    },
    {
      text: '{"isPlayed":"false"}',
    },
    {
      text: '',
    },
  ])('plays the Opening where the file holds "$text"', ({ text }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'opening.json': text,
      });

      const now = yield* openedIn(folder, isPlayed);

      assert.isTrue(now);
    });
  });

  it.effect('holds a choice that cannot be kept until the Launcher closes, and says so', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* fileSystem.makeTempFileScoped();
      const folder = `${file}/Perihelion`;

      const run = yield* openedIn(
        folder,
        Effect.gen(function* () {
          const failure = yield* Effect.flip(choose(false));

          return {
            isPlayed: yield* isPlayed,
            tag: failure._tag,
          };
        }),
      );

      const isPlayedNext = yield* openedIn(folder, isPlayed);

      assert.deepStrictEqual(run, {
        isPlayed: false,
        tag: 'OpeningNotKept',
      });
      assert.isTrue(isPlayedNext);
    });
  });

  it.effect('keeps the last of several choices made at once', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const now = yield* openedIn(
        folder,
        Effect.andThen(
          Effect.forEach([false, true, false, true, false], choose, {
            concurrency: 'unbounded',
          }),
          isPlayed,
        ),
      );

      const next = yield* openedIn(folder, isPlayed);

      assert.deepStrictEqual([now, next], [false, false]);
    });
  });
});
