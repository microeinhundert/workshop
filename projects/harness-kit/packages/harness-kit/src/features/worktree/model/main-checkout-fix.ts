import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, type Path, Predicate, Record, Result } from 'effect';
import { CommandLine } from 'effect/process';

import type { Checkouts } from '#src/features/worktree/model/main-checkout-commands.ts';
import { type GitInvocation, gitInvocation } from '#src/shared/model/git-invocation.ts';
import { shellProgram, shellWord } from '#src/shared/model/printed-text.ts';
import type { ScreenedCommand } from '#src/shared/model/screened-commands.ts';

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
 * A word the kit names no word for ({@link shellWord}), as `quoted` writes it all the same. With a line feed or a tab
 * in it, such as a commit message of several lines, the command still runs as written; an escape or a zero-width
 * character may not arrive where the fix is read, so there it may not. As text to read (`CommandLine.display`) where it
 * cannot be quoted, which only a NUL character makes and parsed shell words never hold.
 */
const unprintable = <Failure>(word: string, quoted: Result.Result<string, Failure>) => {
  return Result.getOrElse(quoted, () => {
    return CommandLine.display([word]);
  });
};

/**
 * A word behind a command's program as the kit prints one.
 */
const argument = (word: string) => {
  return Option.getOrElse(shellWord(word), () => {
    return unprintable(word, CommandLine.quote(word));
  });
};

/**
 * Words as a command line a shell runs, the program first.
 */
const runnable = (words: readonly string[]) => {
  const written = Array.map(words, (word, index) => {
    if (index > 0) {
      return argument(word);
    }

    return Option.getOrElse(shellProgram(word), () => {
      return unprintable(word, CommandLine.join([word]));
    });
  });

  return Array.join(written, ' ');
};

/**
 * The `NAME=value` words the line gives the command, its value quoted where it needs it.
 */
const assignments = (command: ScreenedCommand) => {
  return Array.map(Record.toEntries(command.environment), ([name, value]) => {
    return `${name}=${argument(value)}`;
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
 * The folder of the worktree that stands where `folder` stands in the main checkout.
 */
export const worktreeFolder = (path: Path.Path, folder: string, checkouts: Checkouts) => {
  return path.join(checkouts.worktree, path.relative(checkouts.mainRoot, folder));
};

/**
 * The command run in `target`, quoted so that a shell runs it as written, with the `NAME=value`
 * prefixes the line gave it: `git -C <target> …` for a git command that names its folder with
 * `-C`, else `cd <target> && …`. A wrapper the command ran behind (`sudo`, `sh -c`) is left out.
 */
export const commandIn = (command: ScreenedCommand, target: string) => {
  const prefix = assignments(command);

  return Option.match(folderNamingWords(command, target), {
    onNone: () => {
      return `cd ${argument(target)} && ${Array.join([...prefix, runnable(command.words)], ' ')}`;
    },
    onSome: (words) => {
      return Array.join([...prefix, runnable(words)], ' ');
    },
  });
};

/**
 * The command with the given words in place of its own, quoted so that a shell runs it as written, with the
 * `NAME=value` prefixes the line gave it, in the folder it ran in.
 */
export const commandWith = (command: ScreenedCommand, words: readonly string[]) => {
  return Array.join([...assignments(command), runnable(words)], ' ');
};

/**
 * The `cd` that moves the shell to `target`, as the fix of a line that leaves it in the main checkout says it.
 */
export const moveTo = (target: string) => {
  return `cd ${argument(target)}`;
};
