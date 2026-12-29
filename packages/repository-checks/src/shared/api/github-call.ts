import { PROCESS_GRACE, ToolFailed, unfinishedReport } from '@microeinhundert/effect-kit';
import { type GhCall, ghRun } from '@microeinhundert/git';
import { type Duration, Effect } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * How a call of GitHub's command line is bounded, and what is said where GitHub answers it with an error.
 */
interface CallTerms {
  readonly deadline: Duration.Duration;
  readonly refusal: string;
}

/**
 * Calls GitHub's command line and gives what it prints. Fails with `ToolFailed`
 * where it does not run to its end or answers with an error.
 */
export const githubCall = Effect.fnUntraced(function* (call: GhCall, { deadline, refusal }: CallTerms) {
  const { exitCode, stderr, stdout } = yield* ghRun(call, {
    deadline,
    grace: PROCESS_GRACE,
  }).pipe(
    Effect.mapError(({ reason }) => {
      return ToolFailed.make(unfinishedReport('gh', reason));
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `${refusal}: gh failed with exit code ${exitCode}.`,
      output: stderr,
    });
  }

  return stdout;
});
