import { Console, Effect, Match } from 'effect';

import { syncCodeGraph, type SyncOutcome } from '#src/features/codegraph/api/codegraph-sync.ts';
import { skippedContext, syncedContext, unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';

/**
 * Syncs the CodeGraph index of the repository at `root` and prints the context that tells the agent to ask CodeGraph
 * first; Claude Code adds what a `SessionStart` hook prints to the session. A checkout without its own `codegraph`
 * (a git worktree without `node_modules`) skips the sync with a one-line note, and a failed sync never stops the
 * session: the context then says how to sync by hand.
 */
export const startCodeGraphSession = Effect.fn('startCodeGraphSession')(function* (root: string) {
  const context = yield* syncCodeGraph(root).pipe(
    Effect.map(
      Match.type<SyncOutcome>().pipe(
        Match.when('skipped', () => {
          return skippedContext(root);
        }),
        Match.when('synced', () => {
          return syncedContext(root);
        }),
        Match.exhaustive,
      ),
    ),
    Effect.catchTag('CodeGraphSyncFailed', (failure) => {
      return Effect.succeed(unsyncedContext(root, failure));
    }),
  );

  yield* Console.log(context);
});
