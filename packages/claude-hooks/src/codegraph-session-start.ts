import { Console, Effect } from 'effect';

import { syncedContext, unsyncedContext } from '#src/codegraph-context.ts';
import { syncCodeGraph } from '#src/codegraph-sync.ts';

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
