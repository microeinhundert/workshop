import { Argument, Command } from 'effect/cli';

import { startCodeGraphSession } from '#src/features/codegraph/lib/codegraph-session-start.ts';

/**
 * `codegraph-session-start <root>`: the `SessionStart` hook that syncs the CodeGraph index of the repository at
 * `root` and tells the agent to ask CodeGraph first.
 */
export const codeGraphSessionStartCommand = Command.make(
  'codegraph-session-start',
  {
    root: Argument.Directory('root', {
      mustExist: true,
    }).pipe(Argument.withDescription('The repository root CodeGraph indexes')),
  },
  ({ root }) => {
    return startCodeGraphSession(root);
  },
).pipe(Command.withDescription('Sync the CodeGraph index at session start and tell the agent to ask CodeGraph first'));
