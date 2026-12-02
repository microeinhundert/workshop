import type { Word } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, String } from 'effect';

import { literalText, optionHolds } from '#src/features/protection/model/evaluated-text.ts';

/**
 * The start of a word a declaring builtin names a variable with: `m` of `m`, `m=(…)` or `m[k]=v`.
 */
const DECLARED_NAME = /^[A-Za-z_]\w*/u;

/**
 * The builtins that declare arrays: `declare`, `typeset` and `local`.
 */
const DECLARING_BUILTINS = ['declare', 'local', 'typeset'];

/**
 * The variables a program declares associative arrays among its arguments (`declare -A m`, `local -A m=(…)`), whose
 * subscripts bash expands as text instead of evaluating them; none for any other program.
 */
export const associativeNames = (program: string, args: readonly Word[]): readonly string[] => {
  if (!Array.contains(DECLARING_BUILTINS, program) || !optionHolds(args, 'A')) {
    return [];
  }

  return Array.flatMap(args, ({ parts }) => {
    const text = literalText(parts);

    if (pipe(text, String.startsWith('-'))) {
      return [];
    }

    return pipe(
      text,
      String.match(DECLARED_NAME),
      Option.map((match) => {
        return match[0];
      }),
      Option.toArray,
    );
  });
};
