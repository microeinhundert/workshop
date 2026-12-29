import { Array, Option, pipe, Predicate, Schema, String } from 'effect';

import { closingIndex } from '#src/features/lexer/model/bracket-closing.ts';
import { lexExpansion, lexProcessSubstitution } from '#src/features/lexer/model/expansions.ts';
import { advance, collectUntilNone, consume, escapedText, isAt, isAtEnd, type Lexer, position, reportFailure, spanFrom } from '#src/features/lexer/model/lexer.ts';
import { lexAnsiCQuoted, lexDoubleQuoted, lexSingleQuoted } from '#src/features/lexer/model/quoted-parts.ts';
import { Span } from '#src/features/syntax/model/span.ts';
import { ArrayValue, Word, type WordPart } from '#src/features/syntax/model/syntax-tree.ts';
import { Escaped, Literal } from '#src/features/syntax/model/word-parts.ts';

/**
 * Unquoted text up to the next blank, quote, backslash, expansion or operator character.
 */
const UNQUOTED_TEXT = /^[^ \t\r\n'"\\$`|&;()<>]+/u;

/**
 * A blank, a newline or an operator character, which ends a word. Only the blanks
 * `token-lexer.ts` skips count: bash parts words at a space and a tab alone, and any other
 * character that shows as a gap (a no-break space, a form feed) is a part of the word to it.
 */
const WORD_END = /^[ \t\r\n|&;()<>]/u;

/**
 * The text before an array value: a name, then `=` or `+=`.
 */
const ARRAY_ASSIGNMENT = /^[A-Za-z_]\w*\+?=$/u;

/**
 * What separates the elements of an array value: blanks, newlines, a backslash before a newline and comments.
 */
const ELEMENT_GAP = /^(?:[ \t\r\n]|\\\n|#[^\n]*)+/u;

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
 * Unquoted text, or the one character at the cursor as text
 * when nothing else reads it (a lone `$`, a withheld backtick).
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

  const isTranslated = isAt(lexer, '$"');

  if (isTranslated) {
    advance(lexer, 1);
  }

  if (!isAt(lexer, '"')) {
    return Option.none();
  }

  return Option.some(lexDoubleQuoted(lexer, isTranslated));
};

/**
 * The next part of a word, or nothing at the end of the word.
 */
const lexWordPart = (lexer: Lexer): Option.Option<WordPart> => {
  const start = position(lexer);

  if (isAtEnd(lexer)) {
    return Option.none();
  }

  if (isAt(lexer, '<(') || isAt(lexer, '>(')) {
    return Option.some(lexProcessSubstitution(lexer));
  }

  if (WORD_END.test(pipe(lexer.source, String.slice(start, start + 1)))) {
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
 * Whether a part of a word is literal text.
 */
const isLiteral = Schema.is(Literal);

/**
 * Whether the parts of a word so far open an array assignment at the cursor: a name and `=` or `+=`, then `(`.
 */
const opensArray = (lexer: Lexer, parts: readonly WordPart[]) => {
  return (
    isAt(lexer, '(') &&
    Option.exists(Option.liftPredicate(parts, Predicate.isTupleOf(1)), ([first]) => {
      return isLiteral(first) && ARRAY_ASSIGNMENT.test(first.text);
    })
  );
};

/**
 * The operator that makes a word whose subscript closes an element assignment: `=` or `+=` right after its `]`.
 */
const ELEMENT_OPERATOR = /^\+?=/u;

/**
 * The offset of the cursor just past the `]` that closes a subscript the text at the cursor is `depth` brackets inside,
 * when `=` or `+=` follows it on the same line; none otherwise.
 */
const subscriptEnd = (lexer: Lexer, depth: number) => {
  const text = pipe(lexer.source, String.slice(position(lexer)));

  return pipe(
    closingIndex(lexer, text, {
      brackets: '[]',
      depth,
    }),
    Option.filter((index) => {
      return !pipe(text, String.slice(0, index), String.includes('\n')) && ELEMENT_OPERATOR.test(pipe(text, String.slice(index + 1)));
    }),
    Option.map((index) => {
      return position(lexer) + index + 1;
    }),
  );
};

/**
 * The parts from the cursor up to and past `end`: words' parts, and each
 * blank or operator character before `end`, which a subscript holds as text.
 */
const lexPartsThrough = (lexer: Lexer, end: number) => {
  const runs = collectUntilNone((): Option.Option<readonly WordPart[]> => {
    if (position(lexer) >= end || isAtEnd(lexer)) {
      return Option.none();
    }

    const parts = lexParts(lexer);

    if (Array.isReadonlyArrayNonEmpty(parts)) {
      return Option.some(parts);
    }

    return Option.some([lexUnquotedText(lexer, position(lexer))]);
  });

  return Array.flatten(runs);
};

/**
 * The word an element assignment's word lexed so far continues into, when its subscript is still `depth` brackets
 * open at the cursor and closes, with `=` or `+=` right after its `]`, on the same line: bash reads a word before the
 * command that starts with a name and `[` up to the matching `]`, blanks and operator characters included, so
 * `a[i + 1]=w` is one assignment. The parser asks for it only where an assignment may stand; none otherwise.
 */
export const lexSubscriptRest = (lexer: Lexer, word: Word, depth: number) => {
  return Option.map(subscriptEnd(lexer, depth), (end) => {
    const parts = lexPartsThrough(lexer, end);

    return Word.make({
      parts: [...word.parts, ...parts],
      span: Span.make({
        end: lexer.callerOffset(position(lexer)),
        start: word.span.start,
      }),
    });
  });
};

/**
 * The word at the cursor: the parts up to the next blank or operator
 * character, and the value of an array assignment (`x=(a b)`) after its `=`.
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
