import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigInvalid } from '@microeinhundert/kit-foundation';
import { Array, Effect, Option } from 'effect';

import { brokenConfigPolicies } from '#src/features/config/lib/broken-config-policy.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';
import { managerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The broken configuration every case runs with: an invalid `/work/repository/harness.config.ts`.
 */
const FAILURE = ConfigInvalid.make({
  files: ['/work/repository/harness.config.ts'],
  fix: 'Correct /work/repository/harness.config.ts.',
  message: 'The harness configuration /work/repository/harness.config.ts is invalid: it does not decode.',
});

/**
 * The broken configuration's Policies, resolving a path against the call's folder.
 */
const POLICIES = brokenConfigPolicies(FAILURE, (cwd, file) => {
  return `${cwd}/${file}`;
});

layer(NodeServices.layer)('Broken configuration repair from a workspace folder', (it) => {
  it.effect('denies a bare install from a workspace folder and lets through the install that names the project root, from the folder the session works in', () => {
    return Effect.gen(function* () {
      const checkout = yield* managerCheckout('npm', {
        'packages/site/package.json': {
          name: 'site',
        },
      });

      const workspace = `${checkout}/packages/site`;
      const commands = ['npm ci', `npm ci --prefix ${checkout}`, 'npm ci --prefix ../..', `npm ci --prefix ${workspace}`];

      const verdicts = yield* Effect.forEach(
        commands,
        (command) => {
          return dispatchHook(POLICIES, bashIn(command, workspace));
        },
        {
          concurrency: 1,
        },
      ).pipe(
        withEnvironment({
          CLAUDE_PROJECT_DIR: checkout,
        }),
      );

      assert.deepStrictEqual(
        Array.map(verdicts, (verdict) => {
          return Option.isNone(verdict.denial);
        }),
        [false, true, true, false],
      );
    });
  });
});
