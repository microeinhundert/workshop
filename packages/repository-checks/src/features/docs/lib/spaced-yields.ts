import { Array, String } from 'effect';

/**
 * A `yield*` the formatter rewrote as a multiplication: outside a generator `yield` is an identifier, so oxfmt prints
 * a top-level `yield* x` of a Markdown code block as `yield * x`.
 */
const SPACED_YIELD = /\byield \* /u;

/**
 * The start of a code fence, which opens or closes a code block.
 */
const FENCE = /^\s*(?:```|~~~)/u;

/**
 * Where the reading of a document stands after a line: inside a code block or not, and the lines found so far.
 */
interface Reading {
  readonly found: readonly number[];
  readonly inFence: boolean;
}

/**
 * Reads one line of a document, numbered from 1: a fence opens or closes a
 * code block, and a line inside one that holds a spaced `yield*` is found.
 */
const readLine = (reading: Reading, text: string, line: number): Reading => {
  if (FENCE.test(text)) {
    return {
      ...reading,
      inFence: !reading.inFence,
    };
  }

  if (!reading.inFence || !SPACED_YIELD.test(text)) {
    return reading;
  }

  return {
    ...reading,
    found: Array.append(reading.found, line),
  };
};

/**
 * The lines of a document's code blocks, numbered from 1, that hold a `yield*` the formatter spaced into `yield * `;
 * prose that names the form is not read, since the formatter spaces only code.
 */
export const spacedYieldLines = (text: string): readonly number[] => {
  const start: Reading = {
    found: [],
    inFence: false,
  };

  return Array.reduce(String.split(text, '\n'), start, (reading, line, index) => {
    return readLine(reading, line, index + 1);
  }).found;
};
