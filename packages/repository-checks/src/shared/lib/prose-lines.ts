import { Array, String } from 'effect';

/**
 * The start of a code fence, which opens or closes a code block.
 */
const FENCE = /^\s*(?:```|~~~)/u;

/**
 * A line of a document outside its code blocks, with its number from 1.
 */
export interface ProseLine {
  readonly line: number;
  readonly text: string;
}

/**
 * Where the reading of a document stands after a line: inside a code block or not, and the prose lines so far.
 */
interface Reading {
  readonly inFence: boolean;
  readonly prose: readonly ProseLine[];
}

/**
 * Reads one line of a document: a fence opens or closes a code block, and a line outside one is prose.
 */
const readLine = (reading: Reading, prose: ProseLine): Reading => {
  if (FENCE.test(prose.text)) {
    return {
      ...reading,
      inFence: !reading.inFence,
    };
  }

  if (reading.inFence) {
    return reading;
  }

  return {
    ...reading,
    prose: Array.append(reading.prose, prose),
  };
};

/**
 * The lines of a document outside its code blocks.
 */
export const proseLines = (text: string): readonly ProseLine[] => {
  const start: Reading = {
    inFence: false,
    prose: [],
  };

  return Array.reduce(String.split(text, '\n'), start, (reading, line, index) => {
    return readLine(reading, {
      line: index + 1,
      text: line,
    });
  }).prose;
};
