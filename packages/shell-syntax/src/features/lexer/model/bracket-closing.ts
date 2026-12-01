import { Array, Number, Option, pipe, String, Struct } from 'effect';

import { advance, type Lexer, moveTo, position, reportFailure, rest } from '#src/features/lexer/model/lexer.ts';

/**
 * Where a scan for a closing bracket is: how many brackets it is inside, the quote it is inside (`'`, `"`, or none),
 * and whether a backslash escapes the next character.
 */
interface ClosingScan {
  readonly depth: number;
  readonly escaped: boolean;
  readonly quote: string;
}

/**
 * The depth after a character outside quotes: one more after an opening bracket, one less after a closing one.
 */
const depthAfter = (brackets: string, depth: number, character: string) => {
  if (character === brackets[0]) {
    return Number.increment(depth);
  }

  if (character === brackets[1]) {
    return Number.decrement(depth);
  }

  return depth;
};

/**
 * The characters that open a quote.
 */
const QUOTES = ["'", '"'];

/**
 * The quote inside which a backslash escapes nothing.
 */
const SINGLE_QUOTE = "'";

/**
 * The character that escapes the next one outside single quotes.
 */
const BACKSLASH = '\\';

/**
 * The quote a character leaves the scan in: its own closing quote ends it, and a quote outside quotes opens one.
 */
const quoteAfter = (quote: string, character: string) => {
  if (character === quote) {
    return '';
  }

  if (String.isEmpty(quote) && Array.contains(QUOTES, character)) {
    return character;
  }

  return quote;
};

/**
 * The scan after one more character, skipping quoted text the way bash matches brackets: nothing inside single quotes
 * counts but the closing quote, a backslash elsewhere escapes the next character, and brackets inside quotes do not
 * count.
 */
const closingStep = (brackets: string) => {
  return (scan: ClosingScan, character: string): ClosingScan => {
    if (scan.escaped) {
      return Struct.assign(scan, {
        escaped: false,
      });
    }

    if (character === BACKSLASH && scan.quote !== SINGLE_QUOTE) {
      return Struct.assign(scan, {
        escaped: true,
      });
    }

    return {
      depth: String.isEmpty(scan.quote) ? depthAfter(brackets, scan.depth, character) : scan.depth,
      escaped: false,
      quote: quoteAfter(scan.quote, character),
    };
  };
};

/**
 * The offset of the character that closes a bracket the text is already `depth` brackets inside, skipping quoted and
 * escaped text as bash does, or nothing when it never closes.
 */
export const closingIndex = (text: string, brackets: string, depth: number) => {
  return pipe(
    text,
    String.split(''),
    Array.scan(
      {
        depth,
        escaped: false,
        quote: '',
      },
      closingStep(brackets),
    ),
    Array.findFirstIndex((scan) => {
      return scan.depth === 0;
    }),
    Option.map(Number.decrement),
  );
};

/**
 * How an expansion in brackets opens: its two brackets and how many of them it opens with, two for `$((`.
 */
export interface Bracketing {
  readonly brackets: string;
  readonly depth: number;
}

/**
 * Consumes text up to the bracket that closes it, recording a failure when it never closes, and gives the source text
 * from `start`.
 */
export const consumeBracketed = (lexer: Lexer, start: number, { brackets, depth }: Bracketing) => {
  const opened = position(lexer);

  Option.match(closingIndex(rest(lexer), brackets, depth), {
    onNone: () => {
      moveTo(lexer, lexer.source.length);
      reportFailure(lexer, `The ${pipe(lexer.source, String.slice(start, opened))} that starts here is never closed.`, start);
    },
    onSome: (index) => {
      advance(lexer, index + 1);
    },
  });

  return pipe(lexer.source, String.slice(start, position(lexer)));
};
