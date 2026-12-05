import { assert, describe, it } from '@effect/vitest';
import { Deferred, Duration, Effect, Function, Option } from 'effect';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * How long each stand-in Policy may take.
 */
const TIMEOUT = Duration.millis(100);

/**
 * How long the slow Policy holds the event loop, well past the timeout.
 */
const HELD = Duration.millis(400);

/**
 * How long after the loop is free again the other Policy gets its answer: later than the timers that are overdue.
 */
const ANSWER_AFTER = Duration.millis(20);

/**
 * A Policy's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * A closed `PreToolUse` Policy with the given name and run.
 */
const policy = (name: string, run: Policy['run']): Policy => {
  return {
    events: ['PreToolUse'],
    failMode: 'closed',
    id: PolicyIdSchema.make(name),
    run,
    timeout: TIMEOUT,
  };
};

/**
 * Holds the event loop for a while, as a long synchronous reading does: the thread waits, and no timer fires.
 */
const holdLoop = Effect.sync(() => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Duration.toMillis(HELD));
});

/**
 * Gives the other run its answer once the loop is free again, from a fiber of its own.
 */
const answerLater = (answer: Deferred.Deferred<void>) => {
  return ANSWER_AFTER.pipe(Effect.sleep, Effect.andThen(Deferred.succeed(answer, undefined)), Effect.forkDetach);
};

/**
 * A run that starts after a moment, holds the event loop and then goes on for a while, as a long reading in steps does;
 * once the loop is free it gives the other run its answer.
 */
const busy = (answer: Deferred.Deferred<void>) => {
  return () => {
    return Effect.sleep(Duration.millis(2)).pipe(Effect.andThen(holdLoop), Effect.andThen(answerLater(answer)), Effect.andThen(Effect.sleep(Duration.seconds(1))), Effect.as(ALLOW));
  };
};

/**
 * A run that holds the event loop and returns at once, so that it is done before the timers it made overdue fire.
 */
const holdingThenDone = (answer: Deferred.Deferred<void>) => {
  return () => {
    return Effect.sleep(Duration.millis(2)).pipe(Effect.andThen(holdLoop), Effect.andThen(answerLater(answer)), Effect.as(ALLOW));
  };
};

/**
 * A run that waits for its answer, which comes after the timers that fall due while the loop is held.
 */
const quick = (answer: Deferred.Deferred<void>) => {
  return () => {
    return Deferred.await(answer).pipe(Effect.as(ALLOW));
  };
};

describe('A Policy timeout while another Policy holds the event loop', () => {
  it.live('names the Policy that held the loop, not only the one whose timer fired first', () => {
    return Effect.gen(function* () {
      const answer = yield* Deferred.make<void>();
      const verdict = yield* dispatchHook([policy('quick-one', quick(answer)), policy('busy-one', busy(answer))], preToolUse('git push'));
      const denial = Option.getOrElse(verdict.denial, Function.constant(''));

      assert.include(denial, 'busy-one');
    });
  });

  it.live('names the Policy that held the loop although it returned before the timers fired', () => {
    return Effect.gen(function* () {
      const answer = yield* Deferred.make<void>();
      const verdict = yield* dispatchHook([policy('quick-one', quick(answer)), policy('holding-one', holdingThenDone(answer))], preToolUse('git push'));
      const denial = Option.getOrElse(verdict.denial, Function.constant(''));

      assert.include(denial, 'holding-one');
    });
  });
});
