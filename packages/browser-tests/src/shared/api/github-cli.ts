import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { checkSuccess, REMOTE_TOOL, runTool } from '#src/shared/api/tool-run.ts';

/**
 * Runs GitHub's CLI in the checkout's repository and returns what it printed; it authenticates with `GH_TOKEN` or the
 * user's own login.
 */
export const gh = Effect.fnUntraced(function* (args: readonly string[]) {
  const run = yield* Effect.flatMap(
    runTool(
      'gh',
      ChildProcess.make('gh', args, {
        forceKillAfter: WRITE_GRACE,
        stdin: 'ignore',
      }),
      REMOTE_TOOL,
    ),
    checkSuccess,
  );

  return run.stdout;
});
