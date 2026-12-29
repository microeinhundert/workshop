import { Array, Match, Option, pipe, Predicate, String } from 'effect';

import { isMarked } from '#src/features/invocation/model/left-over-text.ts';
import { partValue, type VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { DoubleQuotedPart, Word, WordPart } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The text a part of a word expands to: the value of a variable `lookup` knows, and the source text of any other
 * expansion or substitution, as `wordText` keeps it.
 */
const expandedPart = (part: DoubleQuotedPart | WordPart, lookup: VariableLookup): string => {
  return Match.value(part).pipe(
    Match.tag('DoubleQuoted', ({ parts }) => {
      return pipe(
        Array.map(parts, (inner) => {
          return expandedPart(inner, lookup);
        }),
        Array.join(''),
      );
    }),
    Match.tag('AnsiCQuoted', 'Arithmetic', 'ArrayValue', 'CommandSubstitution', 'Escaped', 'Literal', 'Parameter', 'ProcessSubstitution', 'SingleQuoted', (single) => {
      return Option.getOrElse(partValue(single, lookup), () => {
        return single.text;
      });
    }),
    Match.exhaustive,
  );
};

/**
 * The text some parts expand to together, where the walk knows the values, else as written: what the shell that expands
 * them hands on, such as the script of `sh -c "git -C $D log"`.
 */
export const expandedParts = (parts: readonly (DoubleQuotedPart | WordPart)[], lookup: VariableLookup) => {
  return pipe(
    Array.map(parts, (part) => {
      return expandedPart(part, lookup);
    }),
    Array.join(''),
  );
};

/**
 * The text a word expands to, as {@link expandedParts} reads it.
 */
export const expandedWord = ({ parts }: Word, lookup: VariableLookup) => {
  return expandedParts(parts, lookup);
};

/**
 * Whether a text still holds an expansion or a substitution (`$X`, `$(…)`, a backtick), which the walk keeps as written
 * where it cannot know its value, or a text the shell splits (`leftOver`).
 */
export const expandsInText: Predicate.Predicate<string> = pipe(isMarked, Predicate.or(String.includes('$')), Predicate.or(String.includes('`')));
