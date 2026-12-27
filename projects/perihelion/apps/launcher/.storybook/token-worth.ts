import { pipe, String } from 'effect';

/**
 * What a token of this name is worth in this window, for this reader.
 */
export const worthOf = (name: string): string => {
  return pipe(getComputedStyle(document.documentElement).getPropertyValue(name), String.trim);
};
