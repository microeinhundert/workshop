import { invocations, parse, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe } from 'effect';
import type { ChildProcess } from 'effect/process';

import { commandArgv, standardCommands } from '#src/shared/model/command-words.ts';
import { gitInvocation } from '#src/shared/model/git-invocation.ts';

/**
 * Where a `git commit` runs: the folder its command starts in, then each folder a `-C` moves git to.
 */
export interface CommitPlace {
  /**
   * The folder its command starts in.
   */
  readonly cwd: string;
  /**
   * Each folder a `-C` moves git to, in order, relative to the one before or absolute, as `Path.resolve` reads them.
   */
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
 * Where a plain command commits, when it is `git … commit`, read past git's global options (`gitInvocation`); a
 * command whose folder the parser could not follow runs in the line's own folder.
 */
const commandCommitPlace = (command: ChildProcess.StandardCommand, cwd: string): Option.Option<CommitPlace> => {
  const words = commandArgv(command);
  const program = Option.map(Array.head(words), programName);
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
