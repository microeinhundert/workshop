import { Function, MutableRef, Number, Option, pipe, RegExp, String } from 'effect';

import { type Lexer, makeLexer, position } from '#src/features/lexer/model/lexer.ts';
import { lexHeredocParts } from '#src/features/lexer/model/quoted-parts.ts';
import { Span } from '#src/features/syntax/model/span.ts';
import type { DoubleQuotedPart } from '#src/features/syntax/model/syntax-tree.ts';
import { Literal } from '#src/features/syntax/model/word-parts.ts';
import { NODE_COST, spend } from '#src/features/syntax/model/work-meter.ts';

/**
 * How a heredoc opens: the delimiter that closes it, whether the delimiter is quoted, which keeps the body literal, and
 * whether `<<-` lets the closing line start with tabs and strips them from the body.
 */
interface HeredocOpener {
  readonly delimiter: string;
  readonly quoted: boolean;
  readonly stripTabs: boolean;
}

/**
 * A heredoc's body, its parts, and the span of the body with its closing line.
 */
export interface HeredocBody {
  readonly body: string;
  readonly bodySpan: Span;
  readonly parts: readonly DoubleQuotedPart[];
}

/**
 * Leading tabs of every line, which `<<-` strips.
 */
const LEADING_TABS = /^\t+/gmu;

/**
 * Finds where the line after a lexer's current one starts, by reading the rest of that line ahead; nothing when it is
 * the last. The token lexer does (`nextLineStart`), which reads heredocs with this module.
 */
type NextLine = (lexer: Lexer) => Option.Option<number>;

/**
 * Where the next heredoc body of the current line starts: after the bodies already read for the line, or where the
 * next line starts, which is looked for only then; nothing when the line is the last.
 */
const nextBodyStart = (lexer: Lexer, nextLine: NextLine) => {
  return pipe(
    MutableRef.get(lexer.heredocLine),
    Option.map(({ resume }) => {
      return resume;
    }),
    Option.orElse(() => {
      return nextLine(lexer);
    }),
  );
};

/**
 * The line that closes a heredoc: its delimiter alone on a line, after tabs for `<<-`.
 */
const closingLine = ({ delimiter, stripTabs }: HeredocOpener) => {
  return new RegExp.RegExp(`^${stripTabs ? globalThis.String.raw`\t*` : ''}${RegExp.escape(delimiter)}$`, 'mu');
};

/**
 * Notes that the lexer skips the current line's heredoc bodies up to `resume` once it reaches the line's end.
 */
const holdBodies = (lexer: Lexer, bodyStart: number, resume: number) => {
  MutableRef.update(lexer.heredocLine, (line) => {
    return Option.some({
      bodyStart: Option.match(line, {
        onNone: Function.constant(bodyStart),
        onSome: (held) => {
          return held.bodyStart;
        },
      }),
      resume,
    });
  });
};

/**
 * Where the line that closes a heredoc starts in the text after its opener, and how long it is; none when the
 * delimiter never arrives.
 */
const closingLineIn = (text: string, opener: HeredocOpener) => {
  return pipe(
    text,
    String.match(closingLine(opener)),
    Option.flatMap((closing) => {
      return Option.map(Option.fromUndefinedOr(closing.index), (index) => {
        return {
          index,
          length: closing[0].length,
        };
      });
    }),
  );
};

/**
 * A lexer over the text of a heredoc body, which starts at `bodyStart` of `lexer`'s text.
 */
const bodyLexer = (lexer: Lexer, bodyStart: number, text: string) => {
  return makeLexer(
    {
      ...lexer,
      callerOffset: (offset) => {
        return lexer.callerOffset(bodyStart + offset);
      },
      source: text,
    },
    lexer.failures,
  );
};

/**
 * The parts of a heredoc body, the whole text of `body`: the shell expands an unquoted opener's body like text in
 * double quotes, and keeps a quoted opener's body as one literal (none for an empty body).
 */
const bodyParts = (body: Lexer, opener: HeredocOpener): readonly DoubleQuotedPart[] => {
  if (!opener.quoted) {
    return lexHeredocParts(body, opener.stripTabs);
  }

  const text = opener.stripTabs ? pipe(body.source, String.replaceAll(LEADING_TABS, '')) : body.source;

  if (String.isEmpty(text)) {
    return [];
  }

  return [
    Literal.make({
      span: Span.make({
        end: body.callerOffset(body.source.length),
        start: body.callerOffset(0),
      }),
      text,
    }),
  ];
};

/**
 * Reads the body of a heredoc opened on the current line, given how to find where the next line starts, which the lexer
 * then skips, or nothing when its delimiter never arrives: the held lines are then read as commands, as if the opener
 * were none.
 */
export const readHeredocBody = (lexer: Lexer, opener: HeredocOpener, nextLine: NextLine): Option.Option<HeredocBody> => {
  return Option.flatMap(nextBodyStart(lexer, nextLine), (bodyStart) => {
    const text = pipe(lexer.source, String.slice(bodyStart));

    if (!spend(lexer.meter, NODE_COST + text.length + opener.delimiter.length, 'parsing')) {
      return Option.none();
    }

    return Option.map(closingLineIn(text, opener), (closing) => {
      const resume = Number.min(bodyStart + closing.index + closing.length + 1, lexer.source.length);
      const body = pipe(text, String.slice(0, closing.index));

      holdBodies(lexer, bodyStart, resume);

      return {
        body: opener.stripTabs ? pipe(body, String.replaceAll(LEADING_TABS, '')) : body,
        bodySpan: Span.make({
          end: lexer.callerOffset(resume),
          start: lexer.callerOffset(bodyStart),
        }),
        parts: bodyParts(bodyLexer(lexer, bodyStart, body), opener),
      };
    });
  });
};

/**
 * Skips the heredoc bodies of the line that just ended, when there are any, after the lexer consumed the line's
 * newline.
 */
export const skipHeldBodies = (lexer: Lexer) => {
  Option.match(MutableRef.getAndSet(lexer.heredocLine, Option.none()), {
    onNone: Function.constVoid,
    onSome: ({ bodyStart, resume }) => {
      if (bodyStart === position(lexer)) {
        MutableRef.set(lexer.cursor, resume);
      }
    },
  });
};
