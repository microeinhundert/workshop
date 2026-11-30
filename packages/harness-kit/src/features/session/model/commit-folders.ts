import { invocations, parse } from '@studio/shell-syntax';
import { Array, Match, Option, pipe, Predicate, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The git global options that take the next word as their value; `-C`, which also moves git, is read on its own.
 */
const GIT_VALUE_OPTIONS = ['-c', '--config-env', '--exec-path', '--git-dir', '--namespace', '--super-prefix', '--work-tree'];

/**
 * Whether a word is a git global option that takes the next word as its value.
 */
const isValueOption = (word: string) => {
  return Array.contains(GIT_VALUE_OPTIONS, word);
};

/**
 * A folder named relative to another, or absolute.
 */
const folderFrom = (base: string, folder: string) => {
  if (pipe(folder, String.startsWith('/'))) {
    return folder;
  }

  return `${base}/${folder}`;
};

/**
 * The folder a git command of the given arguments commits in, run from the given folder; none when its subcommand is
 * not `commit`. Global options before the subcommand are skipped, and `-C <folder>` moves git as git does.
 */
const commitFolder = (args: readonly string[], folder: string): Option.Option<string> => {
  return Option.flatMap(Array.head(args), (first) => {
    return Match.value(first).pipe(
      Match.when('-C', () => {
        return Option.flatMap(Array.get(args, 1), (moved) => {
          return commitFolder(Array.drop(args, 2), folderFrom(folder, moved));
        });
      }),
      Match.when(isValueOption, () => {
        return commitFolder(Array.drop(args, 2), folder);
      }),
      Match.when(String.startsWith('-'), () => {
        return commitFolder(Array.drop(args, 1), folder);
      }),
      Match.when('commit', () => {
        return Option.some(folder);
      }),
      Match.orElse(() => {
        return Option.none<string>();
      }),
    );
  });
};

/**
 * The plain commands of a command, the commands of a pipe each.
 */
const standardCommands = (command: ChildProcess.Command): readonly ChildProcess.StandardCommand[] => {
  if (ChildProcess.isPipedCommand(command)) {
    return [...standardCommands(command.left), ...standardCommands(command.right)];
  }

  return [command];
};

/**
 * The folder a plain command commits in, when it is `git … commit`; a command whose folder the parser could not follow
 * runs in the line's own folder.
 */
const commandCommitFolder = (command: ChildProcess.StandardCommand, cwd: string) => {
  const words = Array.filter([command.command, ...command.args], Predicate.isString);
  const program = pipe(Array.head(words), Option.map(String.split('/')), Option.flatMap(Array.last));

  if (!Option.contains(program, 'git')) {
    return Option.none<string>();
  }

  return commitFolder(Array.drop(words, 1), command.options.cwd ?? cwd);
};

/**
 * The folders in which a Bash command line, run from the given folder, runs `git commit`: in a list, a pipe, a
 * substitution or behind a wrapper, after `cd` or with `git -C`. A mention inside a quoted string or a heredoc's text
 * is no commit; text the parser cannot read completely is read as far as it can be.
 */
export const commitFolders = (command: string, cwd: string): readonly string[] => {
  const found = invocations(parse(command).script, {
    cwd,
    environment: {},
  });

  return pipe(
    found,
    Array.flatMap((invocation) => {
      return standardCommands(invocation.command);
    }),
    Array.map((standard) => {
      return commandCommitFolder(standard, cwd);
    }),
    Array.getSomes,
    Array.dedupe,
  );
};
