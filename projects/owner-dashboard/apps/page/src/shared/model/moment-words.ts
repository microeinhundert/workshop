import { DateTime } from 'effect';

import { clockTime, isSameDay, LOCALE } from '#src/shared/model/clock.ts';

/**
 * Tells when something was, where the reader is: by the clock, and with its day where that is not today.
 */
export const momentWords = (time: DateTime.Utc, now: DateTime.Zoned): string => {
  const local = DateTime.setZone(time, now.zone);

  if (isSameDay(local, now)) {
    return clockTime(local);
  }

  const day = DateTime.format(local, {
    day: 'numeric',
    locale: LOCALE,
    month: 'short',
  });

  return `${day}, ${clockTime(local)}`;
};
