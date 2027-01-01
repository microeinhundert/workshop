import { DateTime } from 'effect';

/**
 * The language the page is written in, and so the one its times are said in, whatever the browser's.
 */
export const LOCALE = 'en-GB';

/**
 * The time on a clock.
 */
export const clockTime = (time: DateTime.Zoned): string => {
  return DateTime.format(time, {
    hour: '2-digit',
    locale: LOCALE,
    minute: '2-digit',
  });
};

/**
 * Whether both are on one day, where the reader is.
 */
export const isSameDay = (first: DateTime.Zoned, second: DateTime.Zoned): boolean => {
  return DateTime.Equivalence(DateTime.startOf(first, 'day'), DateTime.startOf(second, 'day'));
};
