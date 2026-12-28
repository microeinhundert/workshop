import { Array, Function, Match } from 'effect';

import type { ArithmeticPart, DoubleQuotedPart, Word, WordPart } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * Whether some word parts hold an expansion or a substitution, inside double quotes too; every kind of part is named,
 * so that a new one fails the type check instead of reading as text.
 */
export const holdsExpansion = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): boolean => {
  return Array.some(parts, (part) => {
    return Match.value(part).pipe(
      Match.tag('DoubleQuoted', ({ parts: inner }) => {
        return holdsExpansion(inner);
      }),
      Match.tag('ArrayValue', ({ elements }) => {
        return Array.some(elements, ({ parts: inner }) => {
          return holdsExpansion(inner);
        });
      }),
      Match.tag('AnsiCQuoted', 'Escaped', 'Literal', 'SingleQuoted', Function.constFalse),
      Match.tag('Arithmetic', 'CommandSubstitution', 'Parameter', 'ProcessSubstitution', Function.constTrue),
      Match.exhaustive,
    );
  });
};

/**
 * Whether a word holds an expansion or a substitution: the shell passes on a word that holds none as its text.
 */
export const isExpandedWord = ({ parts }: Word) => {
  return holdsExpansion(parts);
};
