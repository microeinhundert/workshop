import { Array, Option, pipe, Predicate, Schema, String } from 'effect';

import { type Parser, peek, reportFailure, spanSince, take } from '#src/features/parser/model/parser.ts';
import { parseRedirection } from '#src/features/parser/model/redirection-parser.ts';
import { Span } from '#src/features/syntax/model/span.ts';
import { AnyRedirection, Assignment, SimpleCommand, Word } from '#src/features/syntax/model/syntax-tree.ts';
import { Literal } from '#src/features/syntax/model/word-parts.ts';

/**
 * The start of an assignment word: a name, then `=` or `+=`.
 */
const ASSIGNMENT = /^([A-Za-z_]\w*)(\+?)=/u;

/**
 * An element of a simple command.
 */
type Element = AnyRedirection | Assignment | Word;

/**
 * The value of an assignment: the rest of its first literal after the `=`, and the parts after it.
 */
const assignedValue = (word: Word, first: Literal, prefixLength: number) => {
  const start = first.span.start + prefixLength;
  const rest = pipe(first.text, String.slice(prefixLength));

  const head = String.isEmpty(rest)
    ? []
    : [
        Literal.make({
          span: Span.make({
            end: first.span.end,
            start,
          }),
          text: rest,
        }),
      ];

  return Word.make({
    parts: [...head, ...Array.drop(word.parts, 1)],
    span: Span.make({
      end: word.span.end,
      start,
    }),
  });
};

/**
 * The assignment a word is (`NAME=value`, `NAME+=value`), or nothing when it is a plain word.
 */
const assignmentOf = (word: Word) => {
  return pipe(
    Array.head(word.parts),
    Option.filter(Schema.is(Literal)),
    Option.flatMap((first) => {
      return pipe(
        first.text,
        String.match(ASSIGNMENT),
        Option.map((match) => {
          return Assignment.make({
            append: match[2] === '+',
            name: match[1] ?? '',
            span: word.span,
            value: assignedValue(word, first, match[0].length),
          });
        }),
      );
    }),
  );
};

/**
 * The next element of a simple command: a redirection, an assignment before the first word, or a word.
 */
const nextElement = (parser: Parser, afterWord: boolean): Option.Option<Element> => {
  return Option.orElse(parseRedirection(parser), () => {
    const token = peek(parser);

    if (!Predicate.isTagged(token, 'Word')) {
      return Option.none();
    }

    take(parser);

    if (afterWord) {
      return Option.some(token.word);
    }

    return Option.orElse(assignmentOf(token.word), () => {
      return Option.some(token.word);
    });
  });
};

/**
 * A simple command: its assignments, words and redirections in any order up to the next operator.
 */
export const parseSimpleCommand = (parser: Parser) => {
  const start = peek(parser).span.start;

  const elements = Array.unfold(false, (afterWord) => {
    return Option.map(nextElement(parser, afterWord), (element): readonly [Element, boolean] => {
      return [element, afterWord || Predicate.isTagged(element, 'Word')];
    });
  });

  if (Array.isReadonlyArrayEmpty(elements)) {
    reportFailure(parser, 'Expected a command.', peek(parser).span);
  }

  return SimpleCommand.make({
    assignments: Array.filter(elements, Schema.is(Assignment)),
    redirections: Array.filter(elements, Schema.is(AnyRedirection)),
    span: spanSince(parser, start),
    words: Array.filter(elements, Schema.is(Word)),
  });
};
