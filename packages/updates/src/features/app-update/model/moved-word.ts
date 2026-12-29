import { Array } from 'effect';

/**
 * The word an app is opened with by the one that has moved to where it lies. It is told so, and nothing is kept of it:
 * every later opening is as any other.
 */
export const MOVED_WORD = '--moved-here';

/**
 * Whether an app that was opened with these words was opened by the one that has moved to where it lies.
 */
export const hasMovedHere = (args: readonly string[]): boolean => {
  return Array.contains(args, MOVED_WORD);
};
