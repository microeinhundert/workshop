import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Function, pipe, PlatformError, String } from 'effect';
import { TestClock } from 'effect/testing';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { ForgeUnreachable } from '#tests/helpers/stand-in-failures.ts';

/**
 * How long the stand-in Policy may take.
 */
const TIMEOUT = Duration.seconds(2);

/**
 * A closed `PreToolUse` Policy that runs the given effect.
 */
const closedPolicy = (run: Policy['run']): Policy => {
  return {
    events: ['PreToolUse'],
    failMode: 'closed',
    id: PolicyIdSchema.make('push-target'),
    run,
    timeout: TIMEOUT,
  };
};

/**
 * A file system failure of the given kind.
 */
const fileSystemFailure = (tag: PlatformError.SystemErrorTag) => {
  return PlatformError.systemError({
    _tag: tag,
    method: 'readFile',
    module: 'FileSystem',
    pathOrDescriptor: '/folder',
  });
};

describe('The refusal of a closed Policy that could not decide', () => {
  it.effect.each([
    {
      case: 'runs out of time',
      retry: true,
      run: Function.constant(Effect.never),
    },
    {
      case: 'fails with an error of its own',
      retry: true,
      run: Function.constant(
        Effect.fail(
          ForgeUnreachable.make({
            message: 'the forge is unreachable',
          }),
        ),
      ),
    },
    {
      case: 'fails with a file system reason that can pass',
      retry: true,
      run: Function.constant(Effect.fail(fileSystemFailure('Busy'))),
    },
    {
      case: 'fails with a file system reason that stays',
      retry: false,
      run: Function.constant(Effect.fail(fileSystemFailure('BadResource'))),
    },
    {
      case: 'reads a busy file through a helper that dies on it',
      retry: true,
      run: Function.constant(absentWhenUnreadable(Effect.fail(fileSystemFailure('Busy'))).pipe(Effect.andThen(Effect.never))),
    },
    {
      case: 'dies',
      retry: false,
      run: Function.constant(Effect.die(new Error('EISDIR: illegal operation on a directory'))),
    },
    {
      case: 'throws before it returns an effect',
      retry: false,
      run: () => {
        throw new TypeError('not a function');
      },
    },
  ])('advises a retry only where the cause can pass: it $case', ({ retry, run }) => {
    return Effect.gen(function* () {
      const dispatched = yield* Effect.forkChild(dispatchHook([closedPolicy(run)], preToolUse('git push')));

      yield* TestClock.adjust(TIMEOUT);

      const verdict = yield* Fiber.join(dispatched);
      const denial = yield* Effect.fromOption(verdict.denial);
      const fix = pipe(String.split(denial, '\nFix: '), Array.drop(1), Array.join(''));

      assert.strictEqual(pipe(fix, String.includes('Retry the call')), retry);
      assert.include(fix, 'fail mode `open`');
    });
  });
});
