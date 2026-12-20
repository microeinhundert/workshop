import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, type Path, Predicate, Record, Result } from 'effect';
import { CommandLine } from 'effect/process';

import type { Checkouts } from '#src/features/worktree/model/main-checkout-commands.ts';
import { type GitInvocation, gitInvocation } from '#src/shared/model/git-invocation.ts';
import type { ScreenedCommand } from '#src/shared/model/screened-commands.ts';

/**
 * A command the Policy reports, with its folder in the main checkout, resolved.
 */
export interface FoundCommand {
  readonly command: ScreenedCommand;
  readonly folder: string;
  /**
   * Whether it is a `cd` or `pushd` that ends the line in the main checkout, so that the shell's next call starts
   * there, rather than a command that runs there.
   */
  readonly leaves: boolean;
}

/**
 * One global option of a git command, with its value.
 */
type GitOption = GitInvocation['options'][number];

/**
 * Whether a global option of git is the `-C` that moves its folder.
 */
const isMove = (option: GitOption) => {
  return option.name === '-C';
};

/**
 * Words as a command line a shell runs (`CommandLine.join`); as text to read (`CommandLine.display`) for the words
 * `join` cannot write, which only a NUL character makes and parsed shell words never hold.
 */
const runnable = (words: readonly string[]) => {
  return Result.getOrElse(CommandLine.join(words), () => {
    return CommandLine.display(words);
  });
};

/**
 * The `NAME=value` words the line gives the command, its value quoted.
 */
const assignments = (command: ScreenedCommand) => {
  return Array.map(Record.toEntries(command.environment), ([name, value]) => {
    return `${name}=${runnable([value])}`;
  });
};

/**
 * The words of a git command run in `target`: one `-C <target>` in place of its own, and its other global options, its
 * subcommand and its arguments as they were; none for a git command without a subcommand or that gave no `-C`.
 */
const gitWordsIn = (program: string, invocation: GitInvocation, target: string) => {
  if (!Array.some(invocation.options, isMove)) {
    return Option.none<readonly string[]>();
  }

  return Option.map(invocation.subcommand, (subcommand): readonly string[] => {
    const options = Array.flatMap(Array.filter(invocation.options, Predicate.not(isMove)), (option: GitOption) => {
      return [option.name, ...Option.toArray(option.value)];
    });

    return [program, '-C', target, ...options, subcommand, ...invocation.args];
  });
};

/**
 * The words of a command that names its folder with git's `-C`, aimed at `target`; none for any other command.
 */
const folderNamingWords = (command: ScreenedCommand, target: string) => {
  return Option.flatMap(Array.head(command.words), (program) => {
    if (programName(program) !== 'git') {
      return Option.none<readonly string[]>();
    }

    return gitWordsIn(program, gitInvocation(Array.drop(command.words, 1)), target);
  });
};

/**
 * The command aimed at the worktree's folder that stands where its folder stands in the main checkout, quoted so that a
 * shell runs it as written, with the `NAME=value` prefixes the line gave it: `cd <folder>` for a `cd` or `pushd` that
 * ends the line in the main checkout, `git -C <folder> …` for a git command that names its folder with `-C`, else
 * `cd <folder> && …`. A wrapper the command ran behind (`sudo`, `sh -c`) is left out.
 */
export const commandInWorktree = (path: Path.Path, found: FoundCommand, checkouts: Checkouts) => {
  const target = path.join(checkouts.worktree, path.relative(checkouts.mainRoot, found.folder));

  if (found.leaves) {
    return `cd ${runnable([target])}`;
  }

  const prefix = assignments(found.command);

  return Option.match(folderNamingWords(found.command, target), {
    onNone: () => {
      return `cd ${runnable([target])} && ${Array.join([...prefix, runnable(found.command.words)], ' ')}`;
    },
    onSome: (words) => {
      return Array.join([...prefix, runnable(words)], ' ');
    },
  });
};
