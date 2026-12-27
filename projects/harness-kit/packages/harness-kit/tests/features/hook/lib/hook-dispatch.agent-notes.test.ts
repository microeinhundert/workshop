import { assert, describe, it } from '@effect/vitest';
import { Deferred, Duration, Effect, Fiber, Function, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { tellAgent } from '#src/features/hook/lib/agent-notes.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * How long each stand-in Policy may take.
 */
const TIMEOUT = Duration.seconds(2);

/**
 * The call every case dispatches.
 */
const CALL = preToolUse('git push');

/**
 * A `PreToolUse` Policy with the given name that decides as given and then does the given work after the Verdict.
 */
const acting = (name: string, decision: Decision, afterVerdict: NonNullable<Policy['afterVerdict']>): Policy => {
  return {
    afterVerdict,
    events: ['PreToolUse'],
    failMode: 'open',
    id: PolicyIdSchema.make(name),
    run: Function.constant(Effect.succeed(decision)),
    timeout: TIMEOUT,
  };
};

/**
 * A Policy's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

describe('dispatchHook with Policies that tell the agent something after the Verdict', () => {
  it.effect('answers with it behind the context the Policies decided, in the order these are given', () => {
    return Effect.gen(function* () {
      const told = yield* Deferred.make<void>();

      const context = DecisionSchema.cases.Context.make({
        text: 'Decided.',
      });

      const answer = yield* dispatchHook(
        [
          acting('slow', ALLOW, () => {
            return Deferred.await(told).pipe(Effect.andThen(tellAgent('First.')));
          }),
          acting('quick', context, () => {
            return tellAgent('Second.').pipe(Effect.andThen(Deferred.succeed(told, undefined)), Effect.asVoid);
          }),
        ],
        CALL,
      );

      assert.deepStrictEqual(answer.context, Option.some('Decided.\n\nFirst.\n\nSecond.'));
    });
  });

  it.effect('answers with what a Policy told before it ran out of time', () => {
    return Effect.gen(function* () {
      const dispatched = yield* Effect.forkChild(
        dispatchHook(
          [
            acting('telling', ALLOW, () => {
              return tellAgent('Half done.').pipe(Effect.andThen(Effect.never));
            }),
          ],
          CALL,
        ),
      );

      yield* TestClock.adjust(TIMEOUT);
      const answer = yield* Fiber.join(dispatched);

      assert.deepStrictEqual(answer.context, Option.some('Half done.'));
    });
  });
});
