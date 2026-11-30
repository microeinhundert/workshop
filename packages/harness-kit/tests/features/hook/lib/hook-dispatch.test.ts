import { assert, describe, it } from '@effect/vitest';
import { Deferred, Duration, Effect, Fiber, Function, Option, Schema } from 'effect';
import { TestClock } from 'effect/testing';

import { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type FailMode, type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * How long each stand-in Policy may take.
 */
const TIMEOUT = Duration.seconds(2);

/**
 * A `PreToolUse` Policy with the given name, fail mode and decision.
 */
const policy = (name: string, failMode: FailMode, run: Policy['run']): Policy => {
  return {
    events: ['PreToolUse'],
    failMode,
    id: PolicyIdSchema.make(name),
    run,
    timeout: TIMEOUT,
  };
};

/**
 * A deny with the given reason.
 */
const deny = (reason: string) => {
  return DecisionSchema.cases.Deny.make({
    fix: 'Do something else.',
    reason,
  });
};

/**
 * A Policy's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The call every case dispatches.
 */
const CALL = preToolUse('git push');

/**
 * A Policy run that marks its own start and then waits for the other's, so it allows only when both run at once.
 */
const waitingFor = (mine: Deferred.Deferred<void>, theirs: Deferred.Deferred<void>) => {
  return () => {
    return Deferred.succeed(mine, undefined).pipe(Effect.andThen(Deferred.await(theirs)), Effect.as(ALLOW));
  };
};

/**
 * A stand-in Policy's failure.
 */
class ForgeUnreachable extends Schema.TaggedError<
  ForgeUnreachable,
  {
    readonly brand: unique symbol;
  }
>()('ForgeUnreachable', {
  message: Schema.String,
}) {}

describe('Hook dispatch', () => {
  it.effect('runs only the Policies that apply to the call', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook(
        [
          {
            ...policy('after-the-call', 'closed', Function.constant(Effect.succeed(deny('Not this one.')))),
            events: ['PostToolUse'],
          },
          policy('before-the-call', 'closed', Function.constant(Effect.succeed(deny('This one.')))),
        ],
        CALL,
      );

      assert.deepStrictEqual(verdict.denial, Option.some('This one.\nFix: Do something else.'));
    });
  });

  it.effect('runs the matching Policies concurrently', () => {
    return Effect.gen(function* () {
      const first = yield* Deferred.make<void>();
      const second = yield* Deferred.make<void>();

      const dispatched = yield* Effect.forkChild(dispatchHook([policy('first', 'closed', waitingFor(first, second)), policy('second', 'closed', waitingFor(second, first))], CALL));

      yield* TestClock.adjust(TIMEOUT);

      const verdict = yield* Fiber.join(dispatched);
      assert.deepStrictEqual(verdict.denial, Option.none());
    });
  });

  it.effect('keeps the deny of the first Policy configured, even when it decides last', () => {
    return Effect.gen(function* () {
      const dispatched = yield* Effect.forkChild(dispatchHook([policy('slow', 'closed', Function.constant(Effect.as(Effect.sleep(Duration.seconds(1)), deny('Slow.')))), policy('fast', 'closed', Function.constant(Effect.succeed(deny('Fast.'))))], CALL));

      yield* TestClock.adjust(Duration.seconds(1));

      const verdict = yield* Fiber.join(dispatched);
      assert.deepStrictEqual(verdict.denial, Option.some('Slow.\nFix: Do something else.'));
    });
  });

  it.effect.each([
    {
      case: 'fails',
      run: Function.constant(
        Effect.fail(
          ForgeUnreachable.make({
            message: 'the forge is unreachable',
          }),
        ),
      ),
    },
    {
      case: 'dies',
      run: Function.constant(Effect.die(new Error('a bug'))),
    },
    {
      case: 'runs out of time',
      run: Function.constant(Effect.never),
    },
  ])('lets the call through when an open Policy $case', ({ run }) => {
    return Effect.gen(function* () {
      const dispatched = yield* Effect.forkChild(dispatchHook([policy('forge', 'open', run)], CALL));

      yield* TestClock.adjust(TIMEOUT);

      const verdict = yield* Fiber.join(dispatched);
      assert.deepStrictEqual(verdict.denial, Option.none());
    });
  });

  it.effect.each([
    {
      case: 'fails',
      problem: 'ForgeUnreachable: the forge is unreachable',
      run: Function.constant(
        Effect.fail(
          ForgeUnreachable.make({
            message: 'the forge is unreachable',
          }),
        ),
      ),
    },
    {
      case: 'dies',
      problem: 'Error: a bug',
      run: Function.constant(Effect.die(new Error('a bug'))),
    },
    {
      case: 'throws before it returns an effect',
      problem: 'TypeError: not a function',
      run: () => {
        throw new TypeError('not a function');
      },
    },
    {
      case: 'runs out of time',
      problem: 'it did not decide within 2s',
      run: Function.constant(Effect.never),
    },
  ])('denies the call, naming the Policy and why, when a closed Policy $case', ({ problem, run }) => {
    return Effect.gen(function* () {
      const dispatched = yield* Effect.forkChild(dispatchHook([policy('push-target', 'closed', run)], CALL));

      yield* TestClock.adjust(TIMEOUT);

      const verdict = yield* Fiber.join(dispatched);
      const denial = yield* Effect.fromOption(verdict.denial);
      assert.include(denial, `Policy push-target could not decide (${problem}) and fails closed.`);
    });
  });

  it.effect('keeps the closed Policies of the event closed, and only those, when the payload cannot be read', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchUnreadHook(
        [
          policy('lenient', 'open', Function.constant(Effect.succeed(ALLOW))),
          policy('strict', 'closed', Function.constant(Effect.succeed(ALLOW))),
          {
            ...policy('stopping', 'closed', Function.constant(Effect.succeed(ALLOW))),
            events: ['Stop'],
          },
        ],
        'PreToolUse',
        'tool_name is missing',
      );

      const denial = yield* Effect.fromOption(verdict.denial);
      assert.include(denial, 'The hook could not read its PreToolUse payload (tool_name is missing), and Policy strict fails closed.');
    });
  });

  it.effect('lets the call through when the payload cannot be read and no closed Policy applies', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchUnreadHook([policy('lenient', 'open', Function.constant(Effect.succeed(ALLOW)))], 'PreToolUse', 'tool_name is missing');

      assert.deepStrictEqual(verdict.denial, Option.none());
    });
  });
});
