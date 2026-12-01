import { Array, Number, Option, pipe, String } from 'effect';

import { advance, type Lexer, moveTo, position, reportFailure, rest } from '#src/features/lexer/model/lexer.ts';

/**
 * The offset of the character that closes a bracket the text is already `depth` brackets inside, or nothing when it
 * never closes.
 */
export const closingIndex = (text: string, brackets: string, depth: number) => {
  const characters = pipe(text, String.split(''));

  const depths = Array.scan(characters, depth, (open, character) => {
    if (character === brackets[0]) {
      return Number.increment(open);
    }

    if (character === brackets[1]) {
      return Number.decrement(open);
    }

    return open;
  });

  return pipe(
    Array.findFirstIndex(depths, (open) => {
      return open === 0;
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
