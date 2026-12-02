import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Duration, Effect, Fiber, Function } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * How long the stand-in Policy may take.
 */
const TIMEOUT = Duration.seconds(2);

/**
 * A Policy run that never decides.
 */
const NEVER_DECIDES: Policy['run'] = Function.constant(Effect.never);

/**
 * An open `PreToolUse` Policy named `forge` with the given run.
 */
const openPolicy = (run: Policy['run']): Policy => {
  return {
    events: ['PreToolUse'],
    failMode: 'open',
    id: PolicyIdSchema.make('forge'),
    run,
    timeout: TIMEOUT,
  };
};

/**
 * A Policy run that allows every call.
 */
const ALLOWS: Policy['run'] = Function.constant(Effect.succeed(DecisionSchema.cases.Allow.make({})));

layer(structuredLogs, {
  buildPerTest: true,
})('Hook dispatch logs', (it) => {
  it.effect.each([
    {
      case: 'dies',
      problem: 'Error: a bug',
      run: Function.constant(Effect.die(new Error('a bug'))),
    },
    {
      case: 'runs out of time',
      problem: 'it did not decide within 2s',
      run: NEVER_DECIDES,
    },
  ])('logs why an open Policy that $case let the call through', ({ problem, run }) => {
    return Effect.gen(function* () {
      const dispatched = yield* Effect.forkChild(dispatchHook([openPolicy(run)], preToolUse('git push')));

      yield* TestClock.adjust(TIMEOUT);
      yield* Fiber.join(dispatched);

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        {
          annotations: {
            policy: 'forge',
            problem,
          },
          message: 'policy_failed_open',
        },
      ]);
    });
  });

  it.effect('logs that an open Policy let a call through whose payload the hook could not read', () => {
    return Effect.gen(function* () {
      yield* dispatchUnreadHook([openPolicy(NEVER_DECIDES)], 'PreToolUse', 'tool_name is missing');

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        {
          annotations: {
            policy: 'forge',
            problem: 'the hook could not read its PreToolUse payload (tool_name is missing)',
          },
          message: 'policy_failed_open',
        },
      ]);
    });
  });

  it.effect('logs why what a Policy does after the Verdict did not finish', () => {
    return Effect.gen(function* () {
      const dispatched = yield* Effect.forkChild(
        dispatchHook(
          [
            {
              ...openPolicy(ALLOWS),
              afterVerdict: Function.constant(Effect.never),
            },
          ],
          preToolUse('git push'),
        ),
      );

      yield* TestClock.adjust(TIMEOUT);
      yield* Fiber.join(dispatched);

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        {
          annotations: {
            policy: 'forge',
            problem: 'it did not finish within 2s',
          },
          message: 'policy_after_verdict_failed',
        },
      ]);
    });
  });
});
