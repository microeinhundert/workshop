import { Argument, Command } from 'effect/cli';

import { startWorkspaceSession } from '#src/features/workspace/lib/workspace-session-start.ts';

/**
 * `workspace-session-start <root>`: the `SessionStart` hook that warns when the checkout at `root` loads another
 * checkout's `@studio/*` packages, as a git worktree without its own `node_modules` does.
 */
export const workspaceSessionStartCommand = Command.make(
  'workspace-session-start',
  {
    root: Argument.Directory('root', {
      mustExist: true,
    }).pipe(Argument.withDescription('The checkout whose workspace packages its apps should load')),
  },
  ({ root }) => {
    return startWorkspaceSession(root);
  },
).pipe(Command.withDescription("Warn at session start when the checkout's apps would load another checkout's @studio packages"));
