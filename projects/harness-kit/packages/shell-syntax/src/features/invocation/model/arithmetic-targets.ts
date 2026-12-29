import { pipe, String } from 'effect';

import { expandsInText } from '#src/features/invocation/model/expanded-text.ts';

/**
 * An operator that compares, whose `=` assigns nothing: `==`, `!=`, `<=`, `>=`, but not the end of `<<=`.
 */
const COMPARISON = /[=!]=|(?<![<>])[<>]=/gu;

/**
 * An assignment to a variable the arithmetic names itself, as far as its operator: `i =`, `i +=`, `i++`, `--i`. A name
 * right beside an expansion or a quote is only a part of one (`$N`, `${N}E`, `HO$N`).
 */
const NAMED_ASSIGNMENT = /(?<![\w$})\]`'"])[A-Za-z_]\w*\s*(?:(?:[-+*/%&|^]|<<|>>)?=|\+\+|--)|(?:\+\+|--)\s*[A-Za-z_]\w*(?![\w$`'"])/gu;

/**
 * An operator that assigns, in arithmetic without those that compare.
 */
const ASSIGNING = /[=]|\+\+|--/u;

/**
 * Whether arithmetic, as the line wrote it, may assign a variable whose name an expansion gives (`$N = 1`, `++$N`): it
 * holds an expansion, and an assignment that is not plainly to a variable it names. An expansion is taken to give a
 * number or a name, and no assignment of its own.
 */
export const mayAssignHidden = (text: string) => {
  return expandsInText(text) && ASSIGNING.test(pipe(text, String.replaceAll(COMPARISON, ' '), String.replaceAll(NAMED_ASSIGNMENT, ' ')));
};
