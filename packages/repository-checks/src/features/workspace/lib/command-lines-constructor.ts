import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect } from 'effect';

import { besideFindings, callFindings, workspaceFindings } from '#src/features/workspace/lib/command-lines.ts';
import { moduleFindings } from '#src/features/workspace/lib/command-modules.ts';

/**
 * Builds the `command-lines` Check: every command line has one form. A private workspace runs it
 * from `src/app/cli.ts`, a published one from `bin/<name>.mjs`; the `bin` of its manifest names it
 * as its own `Command.make` does; and documents, workflows, shell scripts and manifests call it by
 * that name. A wrapper that hands its arguments to another tool has no `Command`, and is the module
 * `src/app/<name>.ts`. Beside a command line, no script starts another module of `src/`: that task
 * is a subcommand. Each command has the module of its name, `src/app/cli/<name>-command.ts`, and a
 * suite of `tests/app/` starts the command line. The
 * Check does not read calls in TypeScript, nor whether a file is executable.
 */
export const COMMAND_LINES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: ({ files, workspaces }) => {
        const definitions = Array.flatMap(workspaces, (workspace) => {
          return [...workspaceFindings(workspace, files), ...besideFindings(workspace, files), ...moduleFindings(workspace, files)];
        });

        const calls = Array.flatMap(files, callFindings);

        return Effect.succeed(Array.appendAll(definitions, calls));
      },
    };
  },
  name: 'command-lines',
  options: NoOptionsSchema,
});
