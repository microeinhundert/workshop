import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Effect, FileSystem, Option } from 'effect';

import { type AppLauncher, misplacedLauncher, quitsWhileOpen, statesOfLook, statesTo, whileOpen } from '#tests/helpers/launcher-updates.ts';
import { tracesIn, tracesOf } from '#tests/helpers/recorded-sentry.ts';

/**
 * Has a Launcher move that cannot, once it knows where it is: gives why not, and how often it was asked to quit.
 */
const refusedMove = Effect.fnUntraced(function* (launcher: AppLauncher) {
  let refusal = '';

  const quits = yield* quitsWhileOpen(
    launcher,
    Effect.fnUntraced(function* (update) {
      yield* statesTo('NotPossible')(update);
      const { _tag } = yield* Effect.flip(update.move);

      refusal = _tag;
    }),
  );

  return {
    quits,
    refusal,
  };
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('A Launcher that cannot update itself where it is', (it) => {
  it.effect('moves to the Applications folder, quits as the Launcher does, and can update itself there', () => {
    return Effect.gen(function* () {
      const { launcher, moved } = yield* misplacedLauncher;

      const quits = yield* quitsWhileOpen(launcher, (update) => {
        return Effect.andThen(statesTo('NotPossible')(update), update.move);
      });

      const reopened: AppLauncher = {
        ...launcher,
        identity: {
          ...launcher.identity,
          bundle: Option.some(moved),
        },
      };

      const states = yield* whileOpen(reopened, statesOfLook);

      assert.strictEqual(quits, 1);
      assert.isAbove(states.length, 0);
    });
  });

  it.effect('stays open, and says so, where another one lies there already', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { launcher, moved } = yield* misplacedLauncher;

      yield* fileSystem.makeDirectory(moved);
      const refused = yield* refusedMove(launcher);

      deepStrictEqual(refused, {
        quits: 0,
        refusal: 'LauncherPlaceTaken',
      });
    });
  });

  it.effect('stays open, and says so, where it can move nowhere', () => {
    return Effect.gen(function* () {
      const { launcher } = yield* misplacedLauncher;

      const refused = yield* refusedMove({
        ...launcher,
        identity: {
          ...launcher.identity,
          applications: Option.none(),
        },
      });

      deepStrictEqual(refused, {
        quits: 0,
        refusal: 'LauncherNotMoved',
      });
    });
  });

  it.effect('traces the move a person asks for', () => {
    return Effect.gen(function* () {
      const { launcher } = yield* misplacedLauncher;

      const sent = yield* tracesOf(
        whileOpen(launcher, (update) => {
          return Effect.andThen(statesTo('NotPossible')(update), update.move);
        }),
      );

      deepStrictEqual(tracesIn(sent), ['launcher.move']);
    });
  });
});
