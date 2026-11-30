import { assert, describe, it } from '@effect/vitest';
import { Cause, Context, Exit, MutableRef, Runtime } from 'effect';

import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';
import { CommandExited } from '#src/shared/model/command-failures.ts';

/**
 * The exit code the teardown chooses for an outcome.
 */
const exitCodeOf = (exit: Exit.Exit<unknown, unknown>) => {
  const code = MutableRef.make(-1);

  failClosedTeardown(exit, (chosen) => {
    MutableRef.set(code, chosen);
  });

  return MutableRef.get(code);
};

describe('Fail-closed teardown', () => {
  it.each([
    {
      exit: Exit.void,
      expected: 0,
      outcome: 'success',
    },
    {
      exit: Exit.fail('refused'),
      expected: 2,
      outcome: 'failure',
    },
    {
      exit: Exit.die('crashed'),
      expected: 2,
      outcome: 'defect',
    },
    {
      exit: Exit.interrupt(1),
      expected: 2,
      outcome: 'interruption',
    },
    {
      exit: Exit.fail(
        CommandExited.make({
          exitCode: 124,
          message: 'timeout',
        }),
      ),
      expected: 124,
      outcome: 'a failure that names its exit code',
    },
    {
      exit: Exit.failCause(Cause.combine(Cause.interrupt(1), Cause.annotate(Cause.interrupt(), Context.make(Runtime.InterruptExitCode, 143)))),
      expected: 143,
      outcome: 'an interruption that names its exit code',
    },
  ])('exits with $expected on $outcome', ({ exit, expected }) => {
    const code = exitCodeOf(exit);

    assert.strictEqual(code, expected);
  });
});
