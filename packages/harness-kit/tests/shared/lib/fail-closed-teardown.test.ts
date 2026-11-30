import { assert, describe, it } from '@effect/vitest';
import { Cause, Context, Exit, MutableRef, Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';
import { CommandExited, CommandFailed } from '#src/shared/model/command-failures.ts';

/**
 * A failure of another kind that names its exit code with Effect's marker.
 */
class MarkedFailure extends Schema.TaggedError<
  MarkedFailure,
  {
    readonly brand: unique symbol;
  }
>()('MarkedFailure', {}) {
  /**
   * The exit code the failure names.
   */
  override get [Runtime.errorExitCode]() {
    return 3;
  }
}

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
      exit: Exit.fail(
        CommandFailed.make({
          exitCode: 1,
          message: 'The tracker refused the call.',
        }),
      ),
      expected: 1,
      outcome: 'a command failure the remote caused',
    },
    {
      exit: Exit.fail(
        CommandFailed.make({
          exitCode: 2,
          message: 'The title is too long.',
        }),
      ),
      expected: 2,
      outcome: 'a command failure of its usage',
    },
    {
      exit: Exit.fail(MarkedFailure.make({})),
      expected: 3,
      outcome: 'another failure that names its exit code with the runtime marker',
    },
    {
      exit: Exit.fail(
        CliError.ShowHelp.make({
          commandPath: ['harness-kit', 'hook'],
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
      outcome: 'a command exit with its own code',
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
