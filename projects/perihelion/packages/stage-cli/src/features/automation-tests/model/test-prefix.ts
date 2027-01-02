import { Array, pipe, String } from 'effect';

/**
 * Whether the engine takes a test for one under a name prefix: it compares without regard to case.
 */
export const startsWithPrefix = (name: string, prefix: string) => {
  return pipe(name, String.toLowerCase, String.startsWith(String.toLowerCase(prefix)));
};

/**
 * The name prefixes that no test of some names starts with.
 */
export const unmatchedPrefixes = (names: readonly string[], prefixes: readonly string[]) => {
  return Array.filter(prefixes, (prefix) => {
    return !Array.some(names, (name) => {
      return startsWithPrefix(name, prefix);
    });
  });
};
