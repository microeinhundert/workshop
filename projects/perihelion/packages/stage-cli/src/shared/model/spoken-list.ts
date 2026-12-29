import { Array } from 'effect';

/**
 * Parts in words, the last joined with `and`, or with `or` where only one of them holds: `a`, `a and b`, `a, b or c`.
 */
export const spokenList = (parts: readonly [string, ...string[]], conjunction: 'and' | 'or' = 'and') => {
  const last = Array.lastNonEmpty(parts);
  const rest = Array.initNonEmpty(parts);

  if (Array.isReadonlyArrayEmpty(rest)) {
    return last;
  }

  return `${Array.join(rest, ', ')} ${conjunction} ${last}`;
};
