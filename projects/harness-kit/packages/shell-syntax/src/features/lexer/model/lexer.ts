import { Array, Function, Match, MutableRef, Option, pipe, String } from 'effect';

import { SyntaxFailure } from '#src/features/syntax/model/parse-result.ts';
import { Span } from '#src/features/syntax/model/span.ts';
import type { Script } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * How a backtick reads: as a command substitution, as a shell reads it, or as plain text, which a caller withholds it
 * as to keep backticked prose in a commit message inert.
 */
export type BacktickReading = 'substitution' | 'text';

/**
 * Where a nested script ends: at the `)` that closes `$(` or `<(`, or the `}` that closes bash 5.3's `${ …; }`, which
 * the parser consumes, or at the end of the text, such as the inside of a backtick pair.
 */
export type NestedEnd = 'brace' | 'parenthesis' | 'text';

/**
 * How a lexer parses a nested script with the lexer at its first character: where it ends, `end`, and the offset of
 * `lexer`'s text where its opener starts (`$(`, `<(`, `${ ` or `${|`, the start of the text for a whole text), at which
 * a script that never closes is reported.
 */
export type NestedParser = (lexer: Lexer, end: NestedEnd, opened: number) => Script;

/**
 * The heredoc bodies waiting below the current line: where the first starts, right after the line's newline, and
 * where the lexer resumes after the last.
 */
interface HeredocLine {
  readonly bodyStart: number;
  readonly resume: number;
}

/**
 * The state of reading one text: the text, the cursor, the failures met so far, the heredoc bodies of the current line
 * and how to parse a nested script, such as the body of `$(…)`. Spans are offsets of the text the caller parsed.
 */
export interface Lexer {
  readonly backticks: BacktickReading;
  /**
   * Gives the offset in the text the caller parsed for an offset of the text being read.
   */
  readonly callerOffset: (offset: number) => number;
  readonly cursor: MutableRef.MutableRef<number>;
  readonly failures: MutableRef.MutableRef<readonly SyntaxFailure[]>;
  readonly heredocLine: MutableRef.MutableRef<Option.Option<HeredocLine>>;
  readonly parseNested: NestedParser;
  /**
   * The text being read, which may sit inside the text the caller parsed, with escapes removed, as the inside of a
   * backtick pair does.
   */
  readonly source: string;
}

/**
 * Where a lexer starts reading: its text, where each offset of it sits in the caller's text, and how it reads
 * backticks and parses nested scripts.
 */
export interface LexerStart {
  readonly backticks: BacktickReading;
  readonly callerOffset: (offset: number) => number;
  readonly parseNested: NestedParser;
  readonly source: string;
}

/**
 * A lexer at the start of its text, collecting failures into `failures`.
 */
export const makeLexer = (start: LexerStart, failures: MutableRef.MutableRef<readonly SyntaxFailure[]>): Lexer => {
  return {
    ...start,
    cursor: MutableRef.make(0),
    failures,
    heredocLine: MutableRef.make(Option.none()),
  };
};

/**
 * The offset of the cursor in the lexer's own text.
 */
export const position = (lexer: Lexer) => {
  return MutableRef.get(lexer.cursor);
};

/**
 * The text from the cursor to the end.
 */
export const rest = (lexer: Lexer) => {
  return pipe(lexer.source, String.slice(position(lexer)));
};

/**
 * Whether the text at the cursor starts with a prefix.
 */
export const isAt = (lexer: Lexer, prefix: string) => {
  return pipe(rest(lexer), String.startsWith(prefix));
};

/**
 * Whether the cursor is at the end of the text.
 */
export const isAtEnd = (lexer: Lexer) => {
  return position(lexer) >= lexer.source.length;
};

/**
 * Moves the cursor by a number of characters.
 */
export const advance = (lexer: Lexer, length: number) => {
  MutableRef.update(lexer.cursor, (cursor) => {
    return cursor + length;
  });
};

/**
 * Moves the cursor to an offset of the lexer's own text.
 */
export const moveTo = (lexer: Lexer, offset: number) => {
  MutableRef.set(lexer.cursor, offset);
};

/**
 * The text a pattern matches at the cursor, consumed, or nothing when it does not match there. The pattern must start
 * with `^`.
 */
export const consume = (lexer: Lexer, pattern: RegExp) => {
  return pipe(
    rest(lexer),
    String.match(pattern),
    Option.map((match) => {
      advance(lexer, match[0].length);

      return match;
    }),
  );
};

/**
 * The span in the caller's text from an offset of the lexer's own text to the cursor.
 */
export const spanFrom = (lexer: Lexer, start: number) => {
  return Span.make({
    end: lexer.callerOffset(position(lexer)),
    start: lexer.callerOffset(start),
  });
};

/**
 * Records a failure that spans from an offset of the lexer's own text to the cursor.
 */
export const reportFailure = (lexer: Lexer, message: string, start: number) => {
  MutableRef.update(
    lexer.failures,
    Array.append(
      SyntaxFailure.make({
        message,
        span: spanFrom(lexer, start),
      }),
    ),
  );
};

/**
 * The values `next` gives until it gives nothing, in order.
 */
export const collectUntilNone = <Value>(next: () => Option.Option<Value>) => {
  return Array.unfold(undefined, () => {
    return Option.map(next(), (value): readonly [Value, undefined] => {
      return [value, undefined];
    });
  });
};

/**
 * The text a backslash escape keeps: the escaped character, or nothing for an escaped newline, which joins two lines.
 */
export const escapedText = (character: string | undefined): string => {
  return Match.value(character ?? '').pipe(Match.when('\n', Function.constant('')), Match.orElse(Function.identity<string>));
};
