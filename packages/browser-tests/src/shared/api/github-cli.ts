import { ToolFailed, unfinishedReport, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { ghRun } from '@microeinhundert/git';
import { Effect, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { REMOTE_TOOL } from '#src/shared/model/tool-deadlines.ts';

/**
 * Runs GitHub's CLI in the checkout's repository and returns what it printed; it authenticates with `GH_TOKEN` or the
 * user's own login.
 */
export const gh = Effect.fnUntraced(function* (args: readonly string[]) {
  const run = yield* ghRun(
    {
      args,
    },
    {
      deadline: REMOTE_TOOL,
      grace: WRITE_GRACE,
    },
  ).pipe(
    Effect.mapError(({ reason }) => {
      return ToolFailed.make(unfinishedReport('gh', reason));
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `gh failed with exit code ${run.exitCode}.`,
      output: String.concat(run.stdout, run.stderr),
    });
  }

  return run.stdout;
});
