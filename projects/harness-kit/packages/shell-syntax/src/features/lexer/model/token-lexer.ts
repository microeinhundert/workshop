import { Array, Function, MutableList, MutableRef, Number, Option, pipe } from 'effect';

import { skipHeldBodies } from '#src/features/lexer/model/heredoc-reader.ts';
import { advance, consume, isAt, isAtEnd, type Lexer, position, spanFrom } from '#src/features/lexer/model/lexer.ts';
import { OPERATORS, Token } from '#src/features/lexer/model/token.ts';
import { lexWord } from '#src/features/lexer/model/word-lexer.ts';

/**
 * Blanks between tokens, and a backslash before a newline, which joins two lines into one.
 */
const BLANKS = /^(?:[ \t\r]|\\\n)+/u;

/**
 * A comment: a `#` that starts a token, up to the end of the line.
 */
const COMMENT = /^#[^\n]*/u;

/**
 * The file descriptor number right before a redirection operator, such as the `2` of `2>&1`.
 */
const IO_NUMBER = /^(\d+)(?=[<>])/u;

/**
 * The newline at the cursor, after which the lexer skips the heredoc bodies the line opened.
 */
const lexNewline = (lexer: Lexer, start: number) => {
  advance(lexer, 1);

  const span = spanFrom(lexer, start);

  skipHeldBodies(lexer);

  return Token.Newline({
    span,
  });
};

/**
 * The operator at the cursor, or nothing when the cursor is at none.
 */
const lexOperator = (lexer: Lexer, start: number) => {
  return pipe(
    Array.findFirst(OPERATORS, (operator) => {
      return isAt(lexer, operator);
    }),
    Option.map((operator) => {
      advance(lexer, operator.length);

      return Token.Operator({
        operator,
        span: spanFrom(lexer, start),
      });
    }),
  );
};

/**
 * The file descriptor number before a redirection at the cursor, or nothing when the cursor is at none.
 */
const lexIoNumber = (lexer: Lexer, start: number) => {
  return Option.map(consume(lexer, IO_NUMBER), (match) => {
    return Token.IoNumber({
      descriptor: Option.getOrElse(Number.parse(match[0]), Function.constant(0)),
      span: spanFrom(lexer, start),
    });
  });
};

/**
 * The word at the cursor as a token.
 */
const lexWordToken = (lexer: Lexer) => {
  const word = lexWord(lexer);

  return Token.Word({
    span: word.span,
    word,
  });
};

/**
 * The next token after the blanks and the comment at the cursor.
 */
export const nextToken = (lexer: Lexer): Token => {
  consume(lexer, BLANKS);
  consume(lexer, COMMENT);

  const start = position(lexer);

  if (isAtEnd(lexer)) {
    return Token.End({
      span: spanFrom(lexer, start),
    });
  }

  if (isAt(lexer, '\n')) {
    return lexNewline(lexer, start);
  }

  if (isAt(lexer, '<(') || isAt(lexer, '>(')) {
    return lexWordToken(lexer);
  }

  return pipe(
    lexOperator(lexer, start),
    Option.orElse(() => {
      return lexIoNumber(lexer, start);
    }),
    Option.getOrElse(() => {
      return lexWordToken(lexer);
    }),
  );
};

/**
 * Where the line after the one at the cursor starts: right after the newline that ends the line as the shell reads it,
 * past a newline inside quotes or a substitution; nothing when the text ends first. Reads ahead with a copy of the
 * lexer, so the cursor, the failures and the held heredoc bodies stay as they are.
 */
export const nextLineStart = (lexer: Lexer): Option.Option<number> => {
  const ahead: Lexer = {
    ...lexer,
    cursor: MutableRef.make(position(lexer)),
    failures: MutableList.make(),
    heredocLine: MutableRef.make(Option.none()),
  };

  /**
   * The end of the line's newline, reading tokens until it or the end of the text.
   */
  const lineEnd = (): Option.Option<number> => {
    return Token.$match(nextToken(ahead), {
      End: () => {
        return Option.none();
      },
      IoNumber: lineEnd,
      Newline: () => {
        return Option.some(position(ahead));
      },
      Operator: lineEnd,
      Word: lineEnd,
    });
  };

  return lineEnd();
};
