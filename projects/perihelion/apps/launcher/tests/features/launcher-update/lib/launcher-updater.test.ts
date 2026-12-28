import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { writeFiles } from '@microeinhundert/test-kit';
import { AppUpdateState, VersionNumber } from '@microeinhundert/updates';
import type { AppOpening } from '@microeinhundert/updates/mac-app';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Array, Effect, FileSystem, Function, MutableRef, Number, Option, Ref, Stream, String, Struct } from 'effect';

import type { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import type { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { type AppLauncher, appLauncher, begunChange, NEWER_LAUNCHER, offeredLauncher, statesOfLook, statesTo, whileOpen } from '#tests/helpers/launcher-updates.ts';
import { PLAIN_OPENING } from '#tests/helpers/this-launcher.ts';

/**
 * A newer Launcher that is ready.
 */
const READY = AppUpdateState.cases.Ready.make({
  version: NEWER_LAUNCHER,
});

/**
 * A Launcher whose start gave this.
 */
const launcherOpenedWith = (opening: Partial<AppOpening>) => {
  return Effect.map(appLauncher, (launcher): AppLauncher => {
    return {
      ...launcher,
      opening: {
        ...PLAIN_OPENING,
        ...opening,
      },
    };
  });
};

/**
 * Opens a Launcher for as long as the effect runs, and gives how often it was asked to quit meanwhile.
 */
const quitsWhileOpen = Effect.fnUntraced(function* <Value, Failure, Requirements>(launcher: AppLauncher, use: (update: LauncherUpdate['Service']) => Effect.Effect<Value, Failure, Requirements>) {
  const quits = yield* Ref.make(0);

  yield* whileOpen(launcher, use, Ref.update(quits, Number.increment));

  return yield* Ref.get(quits);
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('The update of the Launcher', (it) => {
  it.effect('fetches a newer Launcher into a folder of its own beside the Stage’s, and says when it is ready', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* offeredLauncher;
      const states = yield* whileOpen(launcher, statesTo('Ready'));

      assertSome(Array.last(states), READY);

      const staged = yield* fileSystem.exists(`${launcher.folder}/launcher/versions/${NEWER_LAUNCHER}`);

      assert.isTrue(staged);
    });
  });

  it.effect('has the newer one take the place of this one, and quits as the Launcher does, where a restart is asked for', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;

      const quits = yield* quitsWhileOpen(launcher, (update) => {
        return Effect.andThen(statesTo('Ready')(update), update.restart);
      });

      const change = yield* begunChange(launcher);

      assert.strictEqual(quits, 1);
      assert.isTrue(Option.exists(change, String.includes(`"version":"${NEWER_LAUNCHER}"`)));
    });
  });

  it.effect('stays open, and says that it does, where no newer one can take its place', () => {
    return Effect.gen(function* () {
      const launcher = yield* appLauncher;

      const quits = yield* quitsWhileOpen(
        launcher,
        Effect.fnUntraced(function* (update) {
          yield* statesOfLook(update);

          const refusal = yield* Effect.flip(update.restart);

          assert.strictEqual(refusal._tag, 'LauncherNotReplaced');
        }),
      );

      const change = yield* begunChange(launcher);

      assert.strictEqual(quits, 0);
      assertNone(change);
    });
  });

  it.effect.each([
    {
      isLate: false,
      stage: 'trial',
      what: 'goes on once its page has answered in time, and the old one is removed',
    },
    {
      isLate: true,
      stage: 'returning',
      what: 'quits once its page has answered too late, and the old one is kept',
    },
  ])('$what, where it is on trial', ({ isLate, stage }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const launcher = yield* launcherOpenedWith({
        hasToConfirm: true,
      });

      yield* writeFiles(`${launcher.folder}/launcher`, {
        [`hand-over/${stage}.json`]: 'the record of the change',
        'aside/Perihelion.app/Contents/Info.plist': 'the old Launcher',
      });

      const quits = yield* quitsWhileOpen(launcher, Struct.get('pageAnswered'));
      const isOldKept = yield* fileSystem.exists(`${launcher.folder}/launcher/aside/Perihelion.app`);

      assert.strictEqual(quits, isLate ? 1 : 0);
      assert.strictEqual(isOldKept, isLate);
    });
  });

  it.effect('tells of the newer one that this opening found set aside', () => {
    return Effect.gen(function* () {
      const setAside = {
        inUse: VersionNumber.make('0.1.0'),
        version: NEWER_LAUNCHER,
      };

      const launcher = yield* launcherOpenedWith({
        setAside: Option.some(setAside),
      });

      const states = yield* whileOpen(launcher, statesTo('SetAside'));

      assertSome(Array.last(states), AppUpdateState.cases.SetAside.make(setAside));
    });
  });

  it.effect.each<{
    readonly changedOf: (identity: ThisLauncher['Service']) => ThisLauncher['Service'];
    readonly what: string;
  }>([
    {
      changedOf: Struct.evolve({
        source: Function.constant(Option.none()),
      }),
      what: 'whose build names no place to download from',
    },
    {
      changedOf: Struct.evolve({
        bundle: Function.constant(Option.none()),
      }),
      what: 'that lies in no app',
    },
  ])('is off for a Launcher $what', ({ changedOf }) => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;

      const changed = {
        ...launcher,
        identity: changedOf(launcher.identity),
      };

      const states = yield* whileOpen(changed, ({ changes }) => {
        return changes.pipe(Stream.take(1), Stream.runCollect);
      });

      deepStrictEqual(Array.map(states, Struct.get('_tag')), ['Off']);
      assert.strictEqual(MutableRef.get(launcher.server.listings), 0);
    });
  });
});
