import { Function, MutableRef, Number, Option, pipe, RegExp, String } from 'effect';

import { type Lexer, position, rest } from '#src/features/lexer/model/lexer.ts';
import { Span } from '#src/features/syntax/model/span.ts';

/**
 * How a heredoc opens: the delimiter that closes it, and whether `<<-` lets the closing line start with tabs and strips
 * them from the body.
 */
export interface HeredocOpener {
  readonly delimiter: string;
  readonly stripTabs: boolean;
}

/**
 * A heredoc's body, and the span of the body with its closing line.
 */
export interface HeredocBody {
  readonly body: string;
  readonly bodySpan: Span;
}

/**
 * Leading tabs of every line, which `<<-` strips.
 */
const LEADING_TABS = /^\t+/gmu;

/**
 * Where the next heredoc body of the current line starts: after the bodies already read for the line, or after the
 * line's newline; nothing when the line is the last.
 */
const nextBodyStart = (lexer: Lexer) => {
  return pipe(
    MutableRef.get(lexer.heredocLine),
    Option.map(({ resume }) => {
      return resume;
    }),
    Option.orElse(() => {
      return pipe(
        rest(lexer),
        String.indexOf('\n'),
        Option.map((index) => {
          return position(lexer) + index + 1;
        }),
      );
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
 * Reads the body of a heredoc opened on the current line, which the lexer then skips, or nothing when its delimiter
 * never arrives: the held lines are then read as commands, as if the opener were none.
 */
export const readHeredocBody = (lexer: Lexer, opener: HeredocOpener): Option.Option<HeredocBody> => {
  return Option.flatMap(nextBodyStart(lexer), (bodyStart) => {
    const text = pipe(lexer.source, String.slice(bodyStart));

    return Option.map(closingLineIn(text, opener), (closing) => {
      const resume = Number.min(bodyStart + closing.index + closing.length + 1, lexer.source.length);
      const body = pipe(text, String.slice(0, closing.index));

      holdBodies(lexer, bodyStart, resume);

      return {
        body: opener.stripTabs ? pipe(body, String.replaceAll(LEADING_TABS, '')) : body,
        bodySpan: Span.make({
          end: resume + lexer.offset,
          start: bodyStart + lexer.offset,
        }),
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
