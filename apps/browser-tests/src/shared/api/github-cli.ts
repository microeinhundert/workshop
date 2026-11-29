import { Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';

/**
 * Runs GitHub's CLI in the checkout's repository and returns what it printed; it authenticates with `GH_TOKEN` or the
 * user's own login.
 */
export const gh = Effect.fnUntraced(function* (args: readonly string[]) {
  const run = yield* Effect.flatMap(
    runTool(
      'gh',
      ChildProcess.make('gh', args, {
        forceKillAfter: TOOL_SHUTDOWN_GRACE,
      }),
    ),
    requireSuccess,
  );

  return run.stdout;
});
