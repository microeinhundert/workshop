import { allPipelines, type Command, type Location, programName, type Script, type SimpleCommand, wordText } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Predicate, Result, String } from 'effect';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';

/**
 * The programs that run the command after them.
 */
const WRAPPERS = ['sudo', 'doas', 'env', 'nice', 'nohup', 'time', 'command', 'exec', 'timeout', 'stdbuf', 'setsid'];

/**
 * The program a simple command starts, by its words; empty for none.
 */
const firstProgram = (words: readonly string[]) => {
  return pipe(Array.head(words), Option.map(programName), Option.getOrElse(Function.constant('')));
};

/**
 * Whether a simple command runs an interpreter that reads its code from its input from the given word on.
 */
const readsCodeFrom = (words: readonly string[], start: number, folder: string) => {
  return Option.exists(Array.get(words, start), (program) => {
    return Option.exists(interpreterRun(program, Array.drop(words, start + 1), folder), ({ stdin }) => {
      return stdin;
    });
  });
};

/**
 * Whether a simple command runs an interpreter that reads its code from its input, itself or behind a wrapper.
 */
const readsCode = (words: readonly string[], folder: string) => {
  if (readsCodeFrom(words, 0, folder)) {
    return true;
  }

  if (!Array.contains(WRAPPERS, firstProgram(words))) {
    return false;
  }

  return Array.some(words, (_, index) => {
    return readsCodeFrom(words, index, folder);
  });
};

/**
 * The file operands of a `cat` command, the files it feeds the next command of a pipeline.
 */
const catOperands = (words: readonly string[]) => {
  if (firstProgram(words) !== 'cat') {
    return [];
  }

  return Array.filter(Array.drop(words, 1), (word) => {
    return word !== '-' && !pipe(word, String.startsWith('-'));
  });
};

/**
 * The files a command before another in its pipeline feeds it: the file operands of a `cat`.
 */
const fedFiles = (before: Command) => {
  if (!Predicate.isTagged(before, 'SimpleCommand')) {
    return [];
  }

  return catOperands(Array.map(before.words, wordText));
};

/**
 * The targets of the `<` redirections of a simple command.
 */
const inputRedirections = (command: SimpleCommand) => {
  return Array.filterMap(command.redirections, (redirection) => {
    if (!Predicate.isTagged(redirection, 'Redirection') || !Array.contains(['<', '<>'], redirection.operator)) {
      return Result.failVoid;
    }

    return Result.succeed(wordText(redirection.target));
  });
};

/**
 * The files that reach an interpreter reading its code from its input: the target of a `<` redirection on it, and the
 * file operands of the `cat` commands before it in its pipeline, each resolved from the line's folder.
 */
export const inputFiles = (script: Script, location: Location): readonly string[] => {
  return Array.flatMap(allPipelines(script), ({ commands }) => {
    return Array.flatMap(commands, (command, index) => {
      if (!Predicate.isTagged(command, 'SimpleCommand') || !readsCode(Array.map(command.words, wordText), location.cwd)) {
        return [];
      }

      const files = [...inputRedirections(command), ...Array.flatMap(Array.take(commands, index), fedFiles)];

      return Array.map(files, (file) => {
        return resolvePath(location.cwd, expanded(location, file));
      });
    });
  });
};
