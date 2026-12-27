import type { ProcessUnfinished } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect, Predicate, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { type BoundedCommand, runBoundedCommand, type Spawner } from '#src/shared/api/bounded-command.ts';
import { BUILD_TIMED_OUT_FIX, buildTimeLeft } from '#src/shared/api/build-deadline.ts';
import type { RunPlace } from '#src/shared/api/run-place.ts';
import { unfinishedWords } from '#src/shared/api/unfinished-process.ts';

/**
 * The descriptor of release-kit's own standard error, which a build writes both of its outputs to: they show as they
 * come, in the job's log or on the person's terminal, and standard output keeps only what release-kit itself answers.
 * With no pipe to read to its end, the wait ends with the build's own process, whatever helper it leaves running.
 */
const STANDARD_ERROR = 2;

/**
 * Where a build's output is, if it has any, for a failure that release-kit prints after it.
 */
const PRINTED_ABOVE = 'Anything it printed is above.';

/**
 * What is wrong and the step that clears it, for the caller's own failure.
 */
interface FailureWords {
  readonly fix: string;
  readonly message: string;
}

/**
 * A command that runs a Project's own build.
 */
interface BuildCommand<Failure> {
  /**
   * The caller's failure with these words.
   */
  readonly failed: (words: FailureWords) => Failure;
  /**
   * The fix where the build exits with another code than 0.
   */
  readonly fix: string;
  readonly line: BoundedCommand['line'];
  readonly options: Omit<BoundedCommand['options'], 'stderr' | 'stdout'>;
  /**
   * Where release-kit runs; a job where it is left out.
   */
  readonly place?: RunPlace;
  /**
   * What the machine lacks where the command could not start.
   */
  readonly tool: string;
  /**
   * How long it may take where no build job limits it.
   */
  readonly usual: Duration.Duration;
}

/**
 * The words of a build that did not run to its end, which point at its output where it started.
 */
const unfinishedBuild = (command: Pick<BuildCommand<unknown>, 'line' | 'place' | 'tool'>, { reason }: ProcessUnfinished): FailureWords => {
  const { fix, message } = unfinishedWords({
    ...Struct.pick(command, ['place', 'tool']),
    line: Array.join(command.line, ' '),
    timedOut: BUILD_TIMED_OUT_FIX,
  })({
    reason,
  });

  return {
    fix,
    message: Predicate.isTagged(reason, 'ProcessNotStarted') ? message : `${message} ${PRINTED_ABOVE}`,
  };
};

/**
 * Runs a build to its end within what is left of the build job, its output written to {@link STANDARD_ERROR} as it
 * comes. A helper it leaves in its process group is stopped once the build itself has ended.
 */
export const runBuildCommand = Effect.fnUntraced(function* <Failure>(spawner: Spawner, command: BuildCommand<Failure>) {
  const { failed, fix, line, options, usual } = command;
  const timeout = yield* buildTimeLeft(usual);

  const run = yield* runBoundedCommand(spawner, {
    line,
    options: {
      ...options,
      stderr: STANDARD_ERROR,
      stdout: STANDARD_ERROR,
    },
    timeout,
  }).pipe(
    Effect.mapError((error) => {
      return failed(unfinishedBuild(command, error));
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* Effect.fail(
      failed({
        fix,
        message: `\`${Array.join(line, ' ')}\` exited with ${run.exitCode}. ${PRINTED_ABOVE}`,
      }),
    );
  }
});
