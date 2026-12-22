import { Array, Iterable, Number, Option, pipe, String } from 'effect';

import { advance, type Lexer, moveTo, position, reportFailure, rest } from '#src/features/lexer/model/lexer.ts';
import { isSpent, spend } from '#src/features/syntax/model/work-meter.ts';

/**
 * Where a scan for a closing bracket is: at the offset of the last character that counts, how many brackets it is
 * inside, the quote it is inside (`'`, `"`, or none), and the offset of the character a backslash escapes, `-1` for
 * none.
 */
interface ClosingScan {
  readonly at: number;
  readonly depth: number;
  readonly escaped: number;
  readonly quote: string;
}

/**
 * The characters a scan for a closing bracket stops at: the quotes, the backslash and every bracket.
 */
const COUNTED = /["'()[\\\]{}]/gu;

/**
 * What a scan's stop at a character costs beside the characters before it.
 */
const STOP_COST = 8;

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
 * The scan after the next character that counts, skipping quoted text the way bash matches brackets: nothing inside
 * single quotes counts but the closing quote, a backslash elsewhere escapes the next character, and brackets inside
 * quotes do not count.
 */
const scannedCharacter = (brackets: string, scan: ClosingScan, { character, index }: { readonly character: string; readonly index: number }): ClosingScan => {
  if (index === scan.escaped) {
    return {
      ...scan,
      at: index,
    };
  }

  if (character === BACKSLASH && scan.quote !== SINGLE_QUOTE) {
    return {
      ...scan,
      at: index,
      escaped: index + 1,
    };
  }

  return {
    at: index,
    depth: String.isEmpty(scan.quote) ? depthAfter(brackets, scan.depth, character) : scan.depth,
    escaped: -1,
    quote: quoteAfter(scan.quote, character),
  };
};

/**
 * How an expansion in brackets opens: its two brackets and how many of them it opens with, two for `$((`.
 */
interface Bracketing {
  readonly brackets: string;
  readonly depth: number;
}

/**
 * The scan at the start of a text that is already `depth` brackets inside.
 */
const scanFrom = (depth: number): ClosingScan => {
  return {
    at: 0,
    depth,
    escaped: -1,
    quote: '',
  };
};

/**
 * The offset of the character that closes a bracket the text is already `depth` brackets inside, skipping quoted and
 * escaped text as bash does, or nothing when it never closes, or the reading reaches a bound first. It reads no further
 * than that character, and takes from the lexer's meter what it reads: a line may open one bracket after another that
 * never closes.
 */
export const closingIndex = (lexer: Lexer, text: string, { brackets, depth }: Bracketing) => {
  const closed = pipe(
    text,
    String.matchAll(COUNTED),
    Iterable.scan(scanFrom(depth), (scan, match) => {
      const index = match.index ?? scan.at;

      spend(lexer.meter, STOP_COST + index - scan.at, 'parsing');

      return scannedCharacter(brackets, scan, {
        character: match[0],
        index,
      });
    }),
    Iterable.findFirst((scan) => {
      return scan.depth === 0 || isSpent(lexer.meter);
    }),
    Option.filter((scan) => {
      return scan.depth === 0;
    }),
    Option.map(({ at }) => {
      return at;
    }),
  );

  if (Option.isNone(closed)) {
    spend(lexer.meter, text.length, 'parsing');
  }

  return closed;
};

/**
 * Consumes text up to the bracket that closes it, recording a failure when it never closes, and gives the source text
 * from `start`.
 */
export const consumeBracketed = (lexer: Lexer, start: number, bracketing: Bracketing) => {
  const opened = position(lexer);

  Option.match(closingIndex(lexer, rest(lexer), bracketing), {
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
