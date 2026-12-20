import { Array, Function, Option } from 'effect';

import { lostShell, type Shell } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import type { SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { wordExpands } from '#src/features/syntax/model/word-expansion.ts';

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
 * The shell after a script a wrapper ran, walked from `shell` to `after`: `after` for `eval` (behind `command` or
 * `builtin` too), which runs in the current shell, lost for an `eval` of a string the walk cannot read, else `shell`.
 */
export const shellAfterScript = (command: SimpleCommand, unwrapped: Unwrapped, { after, shell }: { readonly after: Shell; readonly shell: Shell }) => {
  const evaluates = Array.some(unwrapped.wrappers, ({ argv }) => {
    return Option.contains(Array.head(argv), 'eval');
  });

  if (!evaluates || !inCurrentShell(unwrapped)) {
    return shell;
  }

  const unread = Array.some(Array.drop(command.words, unwrapped.consumed), wordExpands);

  if (unread) {
    return lostShell(shell);
  }

  return after;
};
