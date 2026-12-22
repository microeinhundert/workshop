import { Array } from 'effect';

/**
 * The value below which the given percent of the sorted values lie, by nearest rank: the value at rank
 * ⌈percent · count / 100⌉, so the 99th percentile of 100 values is the 99th smallest and the 50th is the median; none
 * for no values.
 */
export const percentile = (sorted: readonly number[], percent: number) => {
  return Array.get(sorted, Math.ceil((percent * sorted.length) / 100) - 1);
};
