import { Array, Function, Option, pipe, String } from 'effect';

import { type Shell, withFunction } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { programName, type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import type { SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The wrappers that run what they wrap in the current shell, so that a move behind them moves it.
 */
const CURRENT_SHELL_WRAPPERS = ['builtin', 'command', 'eval'];

/**
 * The commands that run a script the walk does not read in the current shell, which may move it anywhere.
 */
export const SOURCING = ['.', 'source'];

/**
 * Whether every wrapper of a command runs what it wraps in the current shell.
 */
export const inCurrentShell = (unwrapped: Unwrapped) => {
  return Array.every(unwrapped.wrappers, ({ argv }) => {
    return Option.exists(Array.head(argv), (program) => {
      return Array.contains(CURRENT_SHELL_WRAPPERS, programName(program));
    });
  });
};

/**
 * The program and the number of words before its arguments, past a `builtin` in front, which runs the builtin it names.
 */
export const builtinTaken = (unwrapped: Unwrapped) => {
  const program = Option.getOrElse(Array.head(unwrapped.argv), Function.constant(''));

  if (program !== 'builtin') {
    return {
      program,
      taken: 1,
    };
  }

  return {
    program: Option.getOrElse(Array.get(unwrapped.argv, 1), Function.constant('')),
    taken: 2,
  };
};

/**
 * Whether the script a wrapper runs is an `eval` in the current shell (behind `command` too), which sees the current
 * shell's functions and moves it; any other script runs in a child shell.
 */
export const evaluatesHere = (unwrapped: Unwrapped) => {
  const evaluates = Array.some(unwrapped.wrappers, ({ argv }) => {
    return Option.contains(Array.head(argv), 'eval');
  });

  return evaluates && inCurrentShell(unwrapped);
};

/**
 * The script an `eval` in the current shell runs, as bash parses it: the values of its words joined with spaces, so
 * that `eval $X` runs the command `$X` holds; none for another wrapper's script, or where a word's value is unknown
 * (the walk then reads the words as written, and loses the shell after them).
 */
export const evaluatedText = (command: SimpleCommand, unwrapped: Unwrapped, lookup: VariableLookup) => {
  return pipe(
    Option.liftPredicate(unwrapped, evaluatesHere),
    Option.flatMap(({ consumed }) => {
      return pipe(
        command.words,
        Array.drop(consumed),
        Array.map((word) => {
          return wordValue(word, lookup);
        }),
        Option.all,
      );
    }),
    Option.map(Array.join(' ')),
  );
};

/**
 * Whether an `eval` joins a word whose value the walk does not know, so that the script it runs may do anything.
 */
export const evaluatesUnread = (command: SimpleCommand, unwrapped: Unwrapped, lookup: VariableLookup) => {
  return Array.some(Array.drop(command.words, unwrapped.consumed), (word) => {
    return Option.isNone(wordValue(word, lookup));
  });
};

/**
 * The shell after an `unset -f`, which removes the functions it names, so that a name it removes no longer moves the
 * shell; nothing for any other command.
 */
export const shellAfterUnset = (shell: Shell, { program, texts }: { readonly program: string; readonly texts: readonly string[] }) => {
  return pipe(
    Option.liftPredicate(texts, (args) => {
      return program === 'unset' && Array.contains(args, '-f');
    }),
    Option.map((args) => {
      const names = Array.filter(args, (text) => {
        return !pipe(text, String.startsWith('-'));
      });

      return Array.reduce(names, shell, (current, name) => {
        return withFunction(current, {
          moves: false,
          name,
        });
      });
    }),
  );
};
