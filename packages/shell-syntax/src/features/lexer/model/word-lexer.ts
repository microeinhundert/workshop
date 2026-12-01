import { Array, Option, pipe, Predicate, Schema, String } from 'effect';

import { lexExpansion, lexProcessSubstitution } from '#src/features/lexer/model/expansions.ts';
import { advance, collectUntilNone, consume, escapedText, isAt, isAtEnd, type Lexer, position, reportFailure, spanFrom } from '#src/features/lexer/model/lexer.ts';
import { lexAnsiCQuoted, lexDoubleQuoted, lexSingleQuoted } from '#src/features/lexer/model/quoted-parts.ts';
import { ArrayValue, Word, type WordPart } from '#src/features/syntax/model/syntax-tree.ts';
import { Escaped, Literal } from '#src/features/syntax/model/word-parts.ts';

/**
 * Unquoted text up to the next blank, quote, backslash, expansion or operator character.
 */
const UNQUOTED_TEXT = /^[^\s'"\\$`|&;()<>]+/u;

/**
 * A blank or an operator character, which ends a word.
 */
const WORD_END = /^[\s|&;()<>]/u;

/**
 * The text before an array value: a name, then `=` or `+=`.
 */
const ARRAY_ASSIGNMENT = /^[A-Za-z_]\w*\+?=$/u;

/**
 * What separates the elements of an array value: blanks, newlines, a backslash before a newline and comments.
 */
const ELEMENT_GAP = /^(?:\s|\\\n|#[^\n]*)+/u;

/**
 * A backslash and the character it escapes; a backslash before a newline joins the lines.
 */
const BACKSLASH = /^\\([\s\S]?)/u;

/**
 * A backslash and the character it escapes, which keeps that character as text.
 */
const lexEscaped = (lexer: Lexer, start: number) => {
  return pipe(
    consume(lexer, BACKSLASH),
    Option.map((match) => {
      return Escaped.make({
        span: spanFrom(lexer, start),
        text: escapedText(match[1]),
      });
    }),
  );
};

/**
 * Unquoted text, or the one character at the cursor as text when nothing else reads it (a lone `$`, a withheld
 * backtick).
 */
const lexUnquotedText = (lexer: Lexer, start: number) => {
  const text = pipe(
    consume(lexer, UNQUOTED_TEXT),
    Option.map((match) => {
      return match[0];
    }),
    Option.getOrElse(() => {
      advance(lexer, 1);

      return pipe(lexer.source, String.slice(start, start + 1));
    }),
  );

  return Literal.make({
    span: spanFrom(lexer, start),
    text,
  });
};

/**
 * A quoted string at the cursor, or nothing when the cursor is at no quote.
 */
const lexQuoted = (lexer: Lexer): Option.Option<WordPart> => {
  if (isAt(lexer, "'")) {
    return Option.some(lexSingleQuoted(lexer));
  }

  if (isAt(lexer, "$'")) {
    return Option.some(lexAnsiCQuoted(lexer));
  }

  if (isAt(lexer, '$"')) {
    advance(lexer, 1);
  }

  if (!isAt(lexer, '"')) {
    return Option.none();
  }

  return Option.some(lexDoubleQuoted(lexer));
};

/**
 * The next part of a word, or nothing at the end of the word.
 */
const lexWordPart = (lexer: Lexer): Option.Option<WordPart> => {
  const start = position(lexer);

  if (isAt(lexer, '<(') || isAt(lexer, '>(')) {
    return Option.some(lexProcessSubstitution(lexer));
  }

  if (isAtEnd(lexer) || WORD_END.test(pipe(lexer.source, String.slice(start, start + 1)))) {
    return Option.none();
  }

  return pipe(
    lexQuoted(lexer),
    Option.orElse(() => {
      return lexEscaped(lexer, start);
    }),
    Option.orElse((): Option.Option<WordPart> => {
      return lexExpansion(lexer);
    }),
    Option.orElse(() => {
      return Option.some(lexUnquotedText(lexer, start));
    }),
  );
};

/**
 * The parts of the word at the cursor, up to the next blank or operator character.
 */
const lexParts = (lexer: Lexer) => {
  return collectUntilNone(() => {
    return lexWordPart(lexer);
  });
};

/**
 * An array value at the cursor's `(`, up to its `)`: its elements, words separated by blanks, newlines and comments. A
 * value whose `)` never arrives, or that meets an operator, records a failure.
 */
const lexArrayValue = (lexer: Lexer) => {
  const start = position(lexer);

  advance(lexer, 1);

  const elements = collectUntilNone(() => {
    consume(lexer, ELEMENT_GAP);

    const elementStart = position(lexer);

    return Option.map(Option.liftPredicate(lexParts(lexer), Array.isReadonlyArrayNonEmpty), (parts) => {
      return Word.make({
        parts,
        span: spanFrom(lexer, elementStart),
      });
    });
  });

  if (isAt(lexer, ')')) {
    advance(lexer, 1);
  } else {
    reportFailure(lexer, 'Expected `)` to close the array value.', start);
  }

  return ArrayValue.make({
    elements,
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};

/**
 * Whether the parts of a word so far open an array assignment at the cursor: a name and `=` or `+=`, then `(`.
 */
const opensArray = (lexer: Lexer, parts: readonly WordPart[]) => {
  return (
    isAt(lexer, '(') &&
    Option.exists(Option.liftPredicate(parts, Predicate.isTupleOf(1)), ([first]) => {
      return Schema.is(Literal)(first) && ARRAY_ASSIGNMENT.test(first.text);
    })
  );
};

/**
 * The word at the cursor: the parts up to the next blank or operator character, and the value of an array assignment
 * (`x=(a b)`) after its `=`.
 */
export const lexWord = (lexer: Lexer) => {
  const start = position(lexer);
  const parts = lexParts(lexer);

  const array = opensArray(lexer, parts) ? [lexArrayValue(lexer)] : [];

  return Word.make({
    parts: [...parts, ...array],
    span: spanFrom(lexer, start),
  });
};
