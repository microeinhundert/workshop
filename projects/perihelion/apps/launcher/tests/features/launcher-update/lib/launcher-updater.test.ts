import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { AppUpdateState } from '@microeinhundert/updates';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Array, Effect, FileSystem, Function, MutableRef, Number, Option, Ref, Stream, Struct } from 'effect';

import type { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { NEWER_LAUNCHER, offeredLauncher, statesTo, whileOpen } from '#tests/helpers/launcher-updates.ts';

/**
 * A newer Launcher that is ready.
 */
const READY = AppUpdateState.cases.Ready.make({
  version: NEWER_LAUNCHER,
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

  it.effect('quits as the Launcher does where a restart is asked for, and still has the newer one ready the next time', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;
      const quits = yield* Ref.make(0);

      yield* whileOpen(
        launcher,
        (update) => {
          return Effect.andThen(statesTo('Ready')(update), update.restart);
        },
        Ref.update(quits, Number.increment),
      );
      const quit = yield* Ref.get(quits);

      assert.strictEqual(quit, 1);

      MutableRef.set(launcher.server.asked, []);
      const states = yield* whileOpen(launcher, statesTo('Ready'));

      assertSome(Array.last(states), READY);
      deepStrictEqual(MutableRef.get(launcher.server.asked), []);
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
