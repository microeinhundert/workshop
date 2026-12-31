import { DateTime } from 'effect';

/**
 * The language the page is written in, and so the one its times are said in, whatever the browser's.
 */
const LOCALE = 'en-GB';

/**
 * The time on a clock.
 */
const clockTime = (time: DateTime.Zoned) => {
  return DateTime.format(time, {
    hour: '2-digit',
    locale: LOCALE,
    minute: '2-digit',
  });
};

/**
 * Tells when something was, where the reader is: by the clock, and with its day where that is not today.
 */
export const momentWords = (time: DateTime.Utc, now: DateTime.Zoned): string => {
  const local = DateTime.setZone(time, now.zone);

  if (DateTime.Equivalence(DateTime.startOf(local, 'day'), DateTime.startOf(now, 'day'))) {
    return clockTime(local);
  }

  const day = DateTime.format(local, {
    day: 'numeric',
    locale: LOCALE,
    month: 'short',
  });

  return `${day}, ${clockTime(local)}`;
};
