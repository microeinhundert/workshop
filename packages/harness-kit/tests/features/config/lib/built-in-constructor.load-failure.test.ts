import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@studio/test-kit/features/logs/lib/structured-logs.ts';
import { Duration, Effect, Function, Layer, Option, pipe, Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { builtInConstructor, type RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { type FailMode, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Why the stand-in's rule chunk cannot load, as a broken install would say it.
 */
const LOAD_FAILURE = 'Cannot find module ./stand-in-rule-0000.mjs';

/**
 * The rule module the stand-in would load, had its chunk loaded.
 */
interface StandInRules {
  readonly allow: RuleRun;
}

/**
 * The Bash call the stand-in is asked about, from the folder it is placed in.
 */
const CALL = preToolUse('ls');

/**
 * A built-in Policy of the given fail mode whose rule chunk fails to load, as the configuration lists it.
 */
const unloadable = (failMode: FailMode) => {
  const constructor = builtInConstructor({
    decide: (module: StandInRules) => {
      return module.allow;
    },
    failMode,
    matchers: Function.constant({
      events: ['PreToolUse'],
      tools: ['Bash'],
    }),
    name: PolicyConstructorNameSchema.make('stand-in'),
    options: Schema.Struct({}),
    rules: () => {
      return Promise.reject<StandInRules>(new Error(LOAD_FAILURE));
    },
    timeout: Duration.seconds(1),
  });

  return Effect.map(Effect.fromResult(constructor.requireRule({})), (rule) => {
    return {
      ...rule,
      failMode,
      id: PolicyIdSchema.make('stand-in'),
      timeout: Duration.seconds(1),
    };
  });
};

layer(Layer.merge(structuredLogs, SESSION_STATE_LAYER), {
  buildPerTest: true,
})('builtInConstructor with a rule chunk that cannot load', (it) => {
  it.effect('denies the call by a closed fail mode, naming the load failure', () => {
    return Effect.gen(function* () {
      const policy = yield* unloadable('closed');
      const verdict = yield* dispatchHook([policy], CALL).pipe(placedAt(CALL.cwd));

      assert.isTrue(
        Option.exists(verdict.denial, (denial) => {
          return pipe(denial, String.includes(`Policy stand-in could not decide (Error: ${LOAD_FAILURE}) and fails closed.`));
        }),
      );
    });
  });

  it.effect('allows the call by an open fail mode and logs policy_failed_open with the load failure', () => {
    return Effect.gen(function* () {
      const policy = yield* unloadable('open');
      const verdict = yield* dispatchHook([policy], CALL).pipe(placedAt(CALL.cwd));
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(
        [verdict.denial, lines],
        [
          Option.none(),
          [
            {
              annotations: {
                policy: 'stand-in',
                problem: `Error: ${LOAD_FAILURE}`,
              },
              message: 'policy_failed_open',
            },
          ],
        ],
      );
    });
  });
});
