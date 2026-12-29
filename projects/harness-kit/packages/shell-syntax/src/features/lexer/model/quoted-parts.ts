import { Option, pipe, type Predicate, String } from 'effect';

import { decodeAnsiC } from '#src/features/lexer/model/ansi-c.ts';
import { lexExpansion } from '#src/features/lexer/model/expansions.ts';
import { advance, collectUntilNone, consume, escapedText, isAt, isAtEnd, type Lexer, position, reportFailure, rest, spanFrom } from '#src/features/lexer/model/lexer.ts';
import { DoubleQuoted, type DoubleQuotedPart } from '#src/features/syntax/model/syntax-tree.ts';
import { AnsiCQuoted, Escaped, Literal, SingleQuoted } from '#src/features/syntax/model/word-parts.ts';
import { spend } from '#src/features/syntax/model/work-meter.ts';

/**
 * A closed single-quoted string.
 */
const SINGLE_QUOTED = /^'([^']*)'/u;

/**
 * A closed ANSI-C quoted string; a backslash escapes the quote.
 */
const ANSI_C_QUOTED = /^\$'((?:[^'\\]|\\[\s\S])*)'/u;

/**
 * What decoding a character of an ANSI-C quoted string costs, as many of whose characters as not may be escapes.
 */
const DECODING_COST = 32;

/**
 * Text in double quotes up to the next quote, backslash, dollar sign or backtick.
 */
const DOUBLE_QUOTED_TEXT = /^[^"\\$`]+/u;

/**
 * The characters a backslash escapes inside double quotes; before any other it is a plain backslash.
 */
const DOUBLE_QUOTED_ESCAPE = /^\\([$`"\\\n])/u;

/**
 * Text of a heredoc body up to the next backslash, dollar sign or backtick,
 * a line at most, so that `<<-` can strip the tabs that start the next.
 */
const HEREDOC_TEXT = /^(?:[^\\$`\n]+\n?|\n)/u;

/**
 * The characters a backslash escapes in an unquoted heredoc body: those of double quotes but the quote itself.
 */
const HEREDOC_ESCAPE = /^\\([$`\\\n])/u;

/**
 * The tabs that start a line of a heredoc body, which `<<-` strips.
 */
const LEADING_TABS = /^\t+/u;

/**
 * How text reads where expansions and substitutions still run: the text up to the next escape or expansion, the
 * escapes a backslash makes, and whether the cursor is at the end of the text.
 */
interface ExpandedText {
  readonly ended: Predicate.Predicate<Lexer>;
  readonly escape: RegExp;
  readonly text: RegExp;
}

/**
 * How text inside double quotes reads, up to the closing quote.
 */
const DOUBLE_QUOTED: ExpandedText = {
  ended: (lexer) => {
    return isAt(lexer, '"') || isAtEnd(lexer);
  },
  escape: DOUBLE_QUOTED_ESCAPE,
  text: DOUBLE_QUOTED_TEXT,
};

/**
 * How an unquoted heredoc body reads, to the end of the body.
 */
const HEREDOC_BODY: ExpandedText = {
  ended: isAtEnd,
  escape: HEREDOC_ESCAPE,
  text: HEREDOC_TEXT,
};

/**
 * Consumes the rest of the text as an unterminated quoted string, recording the failure, and gives the text.
 */
const unterminated = (lexer: Lexer, start: number, quote: string) => {
  const text = rest(lexer);

  advance(lexer, text.length);
  reportFailure(lexer, `The ${quote} quote that starts here is never closed.`, start);

  return text;
};

/**
 * A single-quoted string, `'…'`, read as it is.
 */
export const lexSingleQuoted = (lexer: Lexer) => {
  const start = position(lexer);

  const text = pipe(
    consume(lexer, SINGLE_QUOTED),
    Option.map((match) => {
      return match[1] ?? '';
    }),
    Option.getOrElse(() => {
      return pipe(unterminated(lexer, start, 'single'), String.slice(1));
    }),
  );

  return SingleQuoted.make({
    span: spanFrom(lexer, start),
    text,
  });
};

/**
 * An ANSI-C quoted string, `$'…'`, with its escapes decoded.
 */
export const lexAnsiCQuoted = (lexer: Lexer) => {
  const start = position(lexer);

  const text = pipe(
    consume(lexer, ANSI_C_QUOTED),
    Option.map((match) => {
      return match[1] ?? '';
    }),
    Option.getOrElse(() => {
      return pipe(unterminated(lexer, start, 'ANSI-C'), String.slice(2));
    }),
  );

  spend(lexer.meter, text.length * DECODING_COST, 'parsing');

  return AnsiCQuoted.make({
    span: spanFrom(lexer, start),
    text: decodeAnsiC(text),
  });
};

/**
 * A backslash in expanded text: the escaped character, nothing for an escaped newline, or a plain backslash.
 */
const lexBackslash = (lexer: Lexer, start: number, escape: RegExp): DoubleQuotedPart => {
  return pipe(
    consume(lexer, escape),
    Option.map((match) => {
      return Escaped.make({
        span: spanFrom(lexer, start),
        text: escapedText(match[1]),
      });
    }),
    Option.getOrElse(() => {
      advance(lexer, 1);

      return Literal.make({
        span: spanFrom(lexer, start),
        text: '\\',
      });
    }),
  );
};

/**
 * The next part of expanded text, or nothing at its end.
 */
const lexExpandedPart = (lexer: Lexer, reading: ExpandedText): Option.Option<DoubleQuotedPart> => {
  const start = position(lexer);

  if (reading.ended(lexer)) {
    return Option.none();
  }

  if (isAt(lexer, '\\')) {
    return Option.some(lexBackslash(lexer, start, reading.escape));
  }

  return pipe(
    lexExpansion(lexer),
    Option.orElse((): Option.Option<DoubleQuotedPart> => {
      return Option.map(consume(lexer, reading.text), (match) => {
        return Literal.make({
          span: spanFrom(lexer, start),
          text: match[0],
        });
      });
    }),
    Option.orElse(() => {
      advance(lexer, 1);

      return Option.some(
        Literal.make({
          span: spanFrom(lexer, start),
          text: pipe(lexer.source, String.slice(start, start + 1)),
        }),
      );
    }),
  );
};

/**
 * A double-quoted string, `"…"`, in which expansions and substitutions still run; `translated` tells whether a dollar
 * sign stood before the quote (`$"…"`), which the lexer is past.
 */
export const lexDoubleQuoted = (lexer: Lexer, translated: boolean) => {
  const start = position(lexer);

  advance(lexer, 1);

  const parts = collectUntilNone(() => {
    return lexExpandedPart(lexer, DOUBLE_QUOTED);
  });

  if (isAt(lexer, '"')) {
    advance(lexer, 1);
  } else {
    reportFailure(lexer, 'The double quote that starts here is never closed.', start);
  }

  return DoubleQuoted.make({
    parts,
    span: spanFrom(lexer, start),
    translated,
  });
};

/**
 * Whether the cursor is where a line starts.
 */
const isAtLineStart = (lexer: Lexer) => {
  const before = pipe(lexer.source, String.slice(0, position(lexer)));

  return String.isEmpty(before) || pipe(before, String.endsWith('\n'));
};

/**
 * The parts of an unquoted heredoc body, the whole text of the lexer, which the shell expands like text in double
 * quotes but for the quote itself, after `<<-` (`stripTabs`) strips the tabs that start each line.
 */
export const lexHeredocParts = (lexer: Lexer, stripTabs: boolean) => {
  return collectUntilNone(() => {
    if (stripTabs && isAtLineStart(lexer)) {
      consume(lexer, LEADING_TABS);
    }

    return lexExpandedPart(lexer, HEREDOC_BODY);
  });
};
