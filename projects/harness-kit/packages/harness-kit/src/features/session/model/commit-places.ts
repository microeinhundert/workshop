import { Array, Function, Option } from 'effect';

import { gitCommands } from '#src/shared/model/git-commands.ts';

/**
 * The folders a Bash command line, run from the given folder, runs `git commit` in, each once and absolute: in a list,
 * a pipe, a substitution or behind a wrapper, after `cd` or with `git -C`, read by the reader every git guard shares
 * (`gitCommands`). A commit pointed at a work tree (`--work-tree`, `GIT_WORK_TREE`) commits there. A mention inside a
 * quoted string or a heredoc's text is no commit; text the parser cannot read completely is read as far as it can be,
 * and a commit whose folder cannot be followed counts for the line's own folder.
 */
export const commitFolders = (command: string, cwd: string): readonly string[] => {
  const commits = Array.filter(
    gitCommands(command, {
      cwd,
      environment: {},
    }),
    ({ invocation }) => {
      return Option.contains(invocation.subcommand, 'commit');
    },
  );

  return Array.dedupe(
    Array.map(commits, ({ location }) => {
      return Option.match(location, {
        onNone: Function.constant(cwd),
        onSome: ({ folder, workTree }) => {
          return Option.getOrElse(workTree, Function.constant(folder));
        },
      });
    }),
  );
};
