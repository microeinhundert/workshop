import { Option, pipe, String } from 'effect';

import { lexExpansion, lexProcessSubstitution } from '#src/features/lexer/model/expansions.ts';
import { advance, collectUntilNone, consume, escapedText, isAt, isAtEnd, type Lexer, position, spanFrom } from '#src/features/lexer/model/lexer.ts';
import { lexAnsiCQuoted, lexDoubleQuoted, lexSingleQuoted } from '#src/features/lexer/model/quoted-parts.ts';
import { Word, type WordPart } from '#src/features/syntax/model/syntax-tree.ts';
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
 * The word at the cursor: the parts up to the next blank or operator character.
 */
export const lexWord = (lexer: Lexer) => {
  const start = position(lexer);

  const parts = collectUntilNone(() => {
    return lexWordPart(lexer);
  });

  return Word.make({
    parts,
    span: spanFrom(lexer, start),
  });
};
