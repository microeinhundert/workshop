import { ToolFailed, unfinishedReport } from '@microeinhundert/effect-kit';
import { Effect, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import type { GitLimits } from '#src/shared/lib/git-run.ts';
import { type GhCall, ghRun } from '#src/shared/lib/github-cli.ts';

/**
 * How a call of GitHub's command line is bounded, and what is said where GitHub answers it with an error.
 */
interface GhTerms extends GitLimits {
  readonly refusal: string;
}

/**
 * Runs GitHub's command line and gives what it printed. Fails with `ToolFailed` where it does not run to its
 * end or GitHub answers with an error, which it prints to both outputs: the answer to one, the reason to the other.
 */
export const ghText = Effect.fnUntraced(function* (call: GhCall, { refusal, ...limits }: GhTerms) {
  const { exitCode, stderr, stdout } = yield* ghRun(call, limits).pipe(
    Effect.mapError(({ reason }) => {
      return ToolFailed.make(unfinishedReport('gh', reason));
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `${refusal}: gh failed with exit code ${exitCode}.`,
      output: String.concat(stdout, stderr),
    });
  }

  return stdout;
});
