import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { sessionCheckout } from '#src/features/checkout/lib/session-checkout.ts';
import { startWorkspaceSession } from '#src/features/workspace/lib/workspace-session-start.ts';

/**
 * `workspace-session-start`: the `SessionStart` hook that warns when the checkout the session works in (the `cwd` of
 * the hook's input) loads another checkout's `@studio/*` packages, as a git worktree without its own `node_modules`
 * does.
 */
export const workspaceSessionStartCommand = Command.make('workspace-session-start', {}, () => {
  return Effect.flatMap(sessionCheckout, startWorkspaceSession);
}).pipe(Command.withDescription("Warn at session start when the checkout's apps would load another checkout's @studio packages"));
