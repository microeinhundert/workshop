import { assert, describe, it } from '@effect/vitest';
import { failing, printing, scriptedSpawner, signalled, type StartedProcess } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { ConfigProvider, Effect, Option, Ref } from 'effect';

import { repositoryOn } from '#src/shared/api/github-identity.ts';

/**
 * A run on a maintainer's machine whose environment names no repository, over a spawner that answers `git remote
 * get-url origin` as given, and the failure it ends with.
 */
const repositoryFailure = Effect.fnUntraced(function* (answer: Parameters<typeof scriptedSpawner>[1]) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  return yield* repositoryOn(scriptedSpawner(started, answer), false).pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({
        env: {},
      }),
    ),
    Effect.flip,
  );
});

describe('repositoryOn', () => {
  it.effect('reads the repository of the origin where the environment names none', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const repository = yield* repositoryOn(
        scriptedSpawner(started, () => {
          return printing('git@github.com:acme/widgets.git\n');
        }),
        false,
      ).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {},
          }),
        ),
      );

      assert.deepStrictEqual(Option.some(repository), Option.some('acme/widgets'));
    });
  });

  it.effect('tells a checkout with no origin to set one, and a git that does not run to answer, rather than telling it to fix its origin', () => {
    return Effect.gen(function* () {
      const noOrigin = yield* repositoryFailure(() => {
        return failing('error: No such remote');
      });

      const hanging = yield* repositoryFailure(() => {
        return signalled('SIGKILL');
      });

      assert.include(noOrigin.fix, 'whose `origin` is the repository on GitHub');
      assert.notInclude(noOrigin.message, 'Reading the checkout');
      assert.include(hanging.message, "Reading the checkout's origin failed too");
      assert.include(hanging.message, 'git remote get-url origin');
      assert.notInclude(hanging.fix, 'whose `origin`');
    });
  });
});
