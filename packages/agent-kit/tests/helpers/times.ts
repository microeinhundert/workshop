import { DateTime, Option } from 'effect';

/**
 * The time a text such as `2026-01-01T12:00:00Z`, or epoch milliseconds, names; the cases write them correctly.
 */
export const timeOf = (input: number | string) => {
  return Option.getOrThrow(DateTime.make(input));
};

/**
 * The time the cases start at.
 */
export const NOON = timeOf('2026-01-01T12:00:00Z');
