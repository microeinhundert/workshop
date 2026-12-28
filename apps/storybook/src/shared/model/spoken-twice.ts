import { Array } from 'effect';

/**
 * What a screen reader said more than once, each a line of a failed test.
 */
export const spokenTwice = (heard: readonly string[]): readonly string[] => {
  const again = Array.filter(heard, (words, index) => {
    return Array.contains(Array.take(heard, index), words);
  });

  return Array.map(Array.dedupe(again), (words) => {
    return `"${words}" is read out more than once`;
  });
};
