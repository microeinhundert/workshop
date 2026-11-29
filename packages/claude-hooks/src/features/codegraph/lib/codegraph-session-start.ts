import { Console, Effect } from 'effect';

import { syncCodeGraph } from '#src/features/codegraph/api/codegraph-sync.ts';
import { syncedContext, unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';

/**
 * Syncs the CodeGraph index of the repository at `root` and prints the context that tells the agent to ask CodeGraph
 * first; Claude Code adds what a `SessionStart` hook prints to the session. A failed sync never stops the session: the
 * context then says how to sync by hand.
 */
export const startCodeGraphSession = Effect.fn('startCodeGraphSession')(function* (root: string) {
  const context = yield* syncCodeGraph(root).pipe(
    Effect.as(syncedContext(root)),
    Effect.catchTag('CodeGraphSyncFailed', (failure) => {
      return Effect.succeed(unsyncedContext(root, failure));
    }),
  );

  yield* Console.log(context);
});
