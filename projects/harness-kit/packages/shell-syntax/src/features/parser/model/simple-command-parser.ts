import { Array, Option, Predicate, Schema } from 'effect';

import { lexSubscriptRest } from '#src/features/lexer/model/word-lexer.ts';
import { assignmentOf, openSubscriptDepth } from '#src/features/parser/model/assignment-word.ts';
import { type Parser, peek, reportFailure, spanSince, take, takeLexed } from '#src/features/parser/model/parser.ts';
import { parseRedirection } from '#src/features/parser/model/redirection-parser.ts';
import { AnyRedirection, Assignment, SimpleCommand, Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * An element of a simple command.
 */
type Element = AnyRedirection | Assignment | Word;

/**
 * The word an assignment may be, taken from the stream: one whose element subscript is still open, continued through
 * blanks and operator characters up to its `]` when `=` or `+=` follows it (`lexSubscriptRest`), as bash reads a word
 * where an assignment may stand; else the word as the lexer read it.
 */
const takeAssignmentWord = (parser: Parser, word: Word) => {
  const joined = Option.flatMap(openSubscriptDepth(word), (depth) => {
    return takeLexed(parser, (lexer) => {
      return lexSubscriptRest(lexer, word, depth);
    });
  });

  return Option.getOrElse(joined, () => {
    take(parser);

    return word;
  });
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

    if (afterWord) {
      take(parser);

      return Option.some(token.word);
    }

    const word = takeAssignmentWord(parser, token.word);

    return Option.orElse(assignmentOf(word), () => {
      return Option.some(word);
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
