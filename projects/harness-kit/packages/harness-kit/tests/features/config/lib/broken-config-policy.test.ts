import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigInvalid } from '@microeinhundert/kit-foundation';
import { Array, Effect, Option } from 'effect';

import { brokenConfigPolicies } from '#src/features/config/lib/broken-config-policy.ts';
import { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { hookInputOf, postToolUseEdit } from '#src/features/testing/lib/hook-payloads.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';

/**
 * The broken configuration every case runs with: an invalid `/work/repository/harness.config.ts`.
 */
const FAILURE = ConfigInvalid.make({
  files: ['/work/repository/harness.config.ts'],
  fix: 'Correct /work/repository/harness.config.ts.',
  message: 'The harness configuration /work/repository/harness.config.ts is invalid: it does not decode.',
});

/**
 * The broken configuration's Policies.
 */
const POLICIES = brokenConfigPolicies(FAILURE);

/**
 * The problem with its fix, as the agent reads it.
 */
const NOTICE = 'The harness configuration /work/repository/harness.config.ts is invalid: it does not decode.\nFix: Correct /work/repository/harness.config.ts.';

layer(NodeServices.layer)('brokenConfigPolicies', (it) => {
  it.effect('shows the problem with its fix at a session start and with a prompt', () => {
    return Effect.gen(function* () {
      const start = yield* dispatchHook(POLICIES, hookInputOf('SessionStart'));
      const prompt = yield* dispatchHook(POLICIES, hookInputOf('UserPromptSubmit'));

      assert.deepStrictEqual(start.context, Option.some(NOTICE));
      assert.deepStrictEqual(prompt.context, Option.some(NOTICE));
    });
  });

  it.effect('decides no tool call and no stop, so the session goes on under its native permission rules', () => {
    return Effect.gen(function* () {
      const verdicts = yield* Effect.forEach(
        [bashIn('git push --force'), postToolUseEdit('README.md'), hookInputOf('Stop')],
        (input) => {
          return dispatchHook(POLICIES, input);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(verdicts, ({ denial, question, stopBlock }) => {
          return [denial, question, stopBlock];
        }),
        Array.replicate([Option.none(), Option.none(), Option.none()], 3),
      );
    });
  });

  it.effect('lets a tool call it cannot read through', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchUnreadHook(POLICIES, 'PreToolUse', 'the payload does not decode');

      assert.isTrue(Option.isNone(verdict.denial));
    });
  });
});
