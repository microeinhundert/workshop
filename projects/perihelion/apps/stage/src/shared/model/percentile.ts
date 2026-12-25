import { Array, Function, Option, Order, pipe } from 'effect';

/**
 * The value below which the given percent of the sorted values lie, by nearest rank: the value at rank
 * ⌈percent · count / 100⌉, so the 99th percentile of 100 values is the 99th smallest; none for no values, and for a
 * percent that is not above 0 and at most 100.
 */
export const percentile = (sorted: readonly number[], percent: number) => {
  return Array.get(sorted, Math.ceil((percent * sorted.length) / 100) - 1);
};

/**
 * The median of the values, in any order: the middle one, or the mean of the two in the middle where their number is
 * even; 0 for none.
 */
export const median = (values: readonly number[]) => {
  const sorted = Array.sort(values, Order.Number);
  const middle = (sorted.length - 1) / 2;

  return pipe(
    Option.zipWith(Array.get(sorted, Math.floor(middle)), Array.get(sorted, Math.ceil(middle)), (lower, upper) => {
      return (lower + upper) / 2;
    }),
    Option.getOrElse(Function.constant(0)),
  );
};
