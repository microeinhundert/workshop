import { commandLinePage } from '@microeinhundert/docs/generators';
import { Array, pipe, String } from 'effect';

import type { CommandLine } from '#src/shared/model/command-line.ts';

/**
 * How a person starts the stage's `remote` command, from the stage's workspace.
 */
const LAUNCHER = 'npm run unreal:remote --';

/**
 * The command line's reference page: every command of `unreal:remote` by its own name, called as a person calls it. The
 * root command, which only holds the others, has no section.
 */
export const remoteCommandLinePage = ({ commands, globalFlags }: CommandLine) => {
  const called = Array.map(Array.drop(commands, 1), (command) => {
    return {
      ...command,
      path: Array.drop(command.path, 1),
      usage: pipe(command.usage, String.replace(/^remote /u, `${LAUNCHER} `)),
    };
  });

  return commandLinePage({
    description: 'Every command of npm run unreal:remote and its flags, which take the same values as the requests they send.',
    file: 'reference/command-line.mdx',
    reference: {
      commands: called,
      globalFlags,
    },
    title: 'Command line',
  });
};
