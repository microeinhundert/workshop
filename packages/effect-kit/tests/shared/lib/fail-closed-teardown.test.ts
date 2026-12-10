import { assert, describe, it } from '@effect/vitest';
import { Cause, Context, Exit, MutableRef, Runtime } from 'effect';
import { CliError } from 'effect/cli';

import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';
import { RefusedWithThree } from '#tests/helpers/stand-in-failures.ts';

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
      outcome: 'a failure that names no exit code',
    },
    {
      exit: Exit.fail(RefusedWithThree.make({})),
      expected: 3,
      outcome: 'a failure that names its exit code with the runtime marker',
    },
    {
      exit: Exit.fail(
        CliError.ShowHelp.make({
          commandPath: ['tool'],
          errors: [
            CliError.MissingArgument.make({
              argument: 'event',
            }),
          ],
        }),
      ),
      expected: 2,
      outcome: 'a usage error, whose runtime marker says 1',
    },
    {
      exit: Exit.fail(
        CliError.ShowHelp.make({
          commandPath: ['tool'],
          errors: [],
        }),
      ),
      expected: 2,
      outcome: 'a bare help request, whose runtime marker says 0',
    },
    {
      exit: Exit.die('crashed'),
      expected: 2,
      outcome: 'a defect',
    },
    {
      exit: Exit.interrupt(1),
      expected: 2,
      outcome: 'an interruption',
    },
    {
      exit: Exit.failCause(Cause.combine(Cause.interrupt(1), Cause.annotate(Cause.interrupt(), Context.make(Runtime.InterruptExitCode, 143)))),
      expected: 143,
      outcome: 'an interruption that names its exit code',
    },
  ])('exits with $expected on $outcome', ({ exit, expected }) => {
    assert.strictEqual(exitCodeOf(exit), expected);
  });
});
