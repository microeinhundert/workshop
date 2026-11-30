import { invocations, parse } from '@studio/shell-syntax';
import { Array, Option, pipe, Predicate, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { gitInvocation } from '#src/shared/model/git-invocation.ts';

/**
 * Where a `git commit` runs: the folder its command starts in (`cwd`), then each folder a `-C` moves git to, in order,
 * relative to the one before or absolute (`moves`), as `Path.resolve` reads them.
 */
export interface CommitPlace {
  readonly cwd: string;
  readonly moves: readonly string[];
}

/**
 * The folders the `-C` options among git's global options name, in order: each word after a `-C`.
 */
const movesOf = (globals: readonly string[]) => {
  return pipe(
    Array.zip(globals, Array.drop(globals, 1)),
    Array.flatMap(([option, folder]) => {
      if (option !== '-C') {
        return [];
      }

      return [folder];
    }),
  );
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
 * Where a plain command commits, when it is `git … commit`, read past git's global options (`gitInvocation`); a
 * command whose folder the parser could not follow runs in the line's own folder.
 */
const commandCommitPlace = (command: ChildProcess.StandardCommand, cwd: string): Option.Option<CommitPlace> => {
  const words = Array.filter([command.command, ...command.args], Predicate.isString);
  const program = pipe(Array.head(words), Option.map(String.split('/')), Option.flatMap(Array.last));
  const args = Array.drop(words, 1);
  const invocation = gitInvocation(args);

  if (!Option.contains(program, 'git') || !Option.contains(invocation.subcommand, 'commit')) {
    return Option.none();
  }

  return Option.some({
    cwd: command.options.cwd ?? cwd,
    moves: movesOf(Array.take(args, args.length - invocation.args.length - 1)),
  });
};

/**
 * Where a Bash command line, run from the given folder, runs `git commit`: in a list, a pipe, a substitution or behind
 * a wrapper, after `cd` or with `git -C`. A mention inside a quoted string or a heredoc's text is no commit; text the
 * parser cannot read completely is read as far as it can be.
 */
export const commitPlaces = (command: string, cwd: string): readonly CommitPlace[] => {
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
      return commandCommitPlace(standard, cwd);
    }),
    Array.getSomes,
  );
};
