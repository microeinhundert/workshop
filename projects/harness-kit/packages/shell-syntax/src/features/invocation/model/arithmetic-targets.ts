import { Array, pipe, String } from 'effect';

import { expandsInText } from '#src/features/invocation/model/expanded-text.ts';

/**
 * The parentheses of an arithmetic expansion: `$((…))`.
 */
const PARENTHESES = /^\$\(\(|\)\)$/gu;

/**
 * An operator that compares, whose `=` assigns nothing: `==`, `!=`, `<=`, `>=`, but not the end of `<<=`.
 */
const COMPARISON = /[=!]=|(?<![<>])[<>]=/gu;

/**
 * What parts the expressions of arithmetic: a comma, and the `;` of a `for` header.
 */
const BETWEEN_EXPRESSIONS = /[,;]/u;

/**
 * An operator that assigns, in an expression without those that compare.
 */
const ASSIGNING = /[=]|\+\+|--/u;

/**
 * An expression that assigns one variable, which it names: `i = $n`, `i += $n`, `i++`, `--i`.
 */
const NAMED_TARGET = /^\s*(?:[A-Za-z_]\w*\s*(?:(?:[-+*/%&|^]|<<|>>)?=(?:(?!\+\+|--)[^=])*|(?:\+\+|--)\s*)|(?:\+\+|--)\s*[A-Za-z_]\w*\s*)$/u;

/**
 * Whether an expression assigns nothing, or one variable, which it names.
 */
const namesTarget = (expression: string) => {
  return !ASSIGNING.test(expression) || NAMED_TARGET.test(expression);
};

/**
 * Whether arithmetic, as the line wrote it, may assign a variable whose name an expansion gives (`$N = 1`, `++$N`): it
 * holds an expansion beside an assignment that is not plainly to a variable it names. An expansion is taken to give a
 * number or a name, and no assignment of its own.
 */
export const mayAssignHidden = (text: string) => {
  const inner = pipe(text, String.replace(PARENTHESES, ''));

  if (!expandsInText(inner)) {
    return false;
  }

  return !pipe(inner, String.replace(COMPARISON, ' '), String.split(BETWEEN_EXPRESSIONS), Array.every(namesTarget));
};
