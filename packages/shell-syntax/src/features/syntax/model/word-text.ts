import { Array, Function, Match, Option, pipe, Predicate, Schema, Struct } from 'effect';

import type { DoubleQuotedPart, Word, WordPart } from '#src/features/syntax/model/syntax-tree.ts';
import { Literal } from '#src/features/syntax/model/word-parts.ts';

/**
 * The text of a part after quote removal; an expansion, a substitution or an array value keeps its source text.
 */
const partText = (part: DoubleQuotedPart | WordPart): string => {
  return Match.value(part).pipe(
    Match.tag('DoubleQuoted', ({ parts }) => {
      return Array.join(Array.map(parts, partText), '');
    }),
    Match.tag('AnsiCQuoted', 'Arithmetic', 'ArrayValue', 'CommandSubstitution', 'Escaped', 'Literal', 'Parameter', 'ProcessSubstitution', 'SingleQuoted', ({ text }) => {
      return text;
    }),
    Match.exhaustive,
  );
};

/**
 * The text of a word after quote removal, as the shell passes it to a command when the word holds no expansion; an
 * expansion or substitution keeps its source text (`$HOME`, `$(date)`).
 */
export const wordText = (word: Word) => {
  return Array.join(Array.map(word.parts, partText), '');
};

/**
 * Whether any part of a word is quoted or escaped, which makes a heredoc delimiter quoted.
 */
export const isQuotedWord = (word: Word) => {
  return Array.some(word.parts, (part) => {
    return !Predicate.isTagged(part, 'Literal');
  });
};

/**
 * The text of a word made of one unquoted literal, such as a reserved word (`if`, `{`) or a program name, or `''`.
 */
export const plainWordText = (word: Word) => {
  return pipe(
    Option.liftPredicate(word.parts, Predicate.isTupleOf(1)),
    Option.map(Array.headNonEmpty),
    Option.filter(Schema.is(Literal)),
    Option.match({
      onNone: Function.constant(''),
      onSome: Struct.get('text'),
    }),
  );
};
