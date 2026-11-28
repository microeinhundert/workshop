import { Array, pipe, String } from 'effect';

/**
 * The first capture group of every match of the pattern in the page, in page order.
 */
export const capturesOf = (page: string, pattern: RegExp) => {
  return pipe(
    page,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map((match) => {
      return match[1];
    }),
  );
};
