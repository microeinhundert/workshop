import { assert, describe, it } from '@effect/vitest';
import { printing, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, Option, Redacted, Ref } from 'effect';

import { gitHubIdentity } from '#src/shared/api/github-identity.ts';

describe('gitHubIdentity', () => {
  it.effect('reads GITHUB_ACTIONS and GITHUB_TOKEN set but empty as unset, and asks gh for the token', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const identity = yield* gitHubIdentity(
        scriptedSpawner(started, () => {
          return printing('gh-token\n');
        }),
      ).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {
              GITHUB_ACTIONS: '',
              GITHUB_TOKEN: '',
            },
          }),
        ),
      );

      const token = yield* identity.token;

      assert.strictEqual(identity.place, 'machine');
      assert.deepStrictEqual(Option.map(token, Redacted.value), Option.some('gh-token'));
    });
  });
});
