import { Array } from 'effect';

/**
 * Parts in words, the last joined with `and`: `a`, `a and b`, `a, b and c`.
 */
export const spokenList = (parts: readonly [string, ...string[]]) => {
  const last = Array.lastNonEmpty(parts);
  const rest = Array.initNonEmpty(parts);

  if (Array.isReadonlyArrayEmpty(rest)) {
    return last;
  }

  return `${Array.join(rest, ', ')} and ${last}`;
};
