import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { sessionCheckout } from '#src/features/checkout/lib/session-checkout.ts';
import { startWorktreeSession } from '#src/features/worktree/lib/worktree-session-start.ts';
import { LOW_DISK_KILOBYTES } from '#src/features/worktree/model/worktree-context.ts';

/**
 * `worktree-session-start`: the `SessionStart` hook that warns when the git worktree the session works in (the `cwd` of
 * the hook's input) starts behind the main checkout's HEAD, and when the disk holding it is nearly full, as it is after
 * many worktree installs.
 */
export const worktreeSessionStartCommand = Command.make('worktree-session-start', {}, () => {
  return Effect.flatMap(sessionCheckout, (root) => {
    return startWorktreeSession(root, LOW_DISK_KILOBYTES);
  });
}).pipe(Command.withDescription("Warn at session start when a worktree is behind the main checkout's HEAD or the disk is nearly full"));
