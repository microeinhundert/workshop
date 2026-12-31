import { DateTime, Duration } from 'effect';

/**
 * Nobody waits for a minute, so less than two are none.
 */
const NO_TIME = Duration.minutes(1.5);

/**
 * What is told in minutes is shorter than this.
 */
const HOURS_TAKE_OVER = Duration.minutes(89.5);

/**
 * What is told in hours is shorter than this.
 */
const DAYS_TAKE_OVER = Duration.hours(47.5);

/**
 * Tells how long ago something was, as roughly as it is long.
 */
export const agoWords = (time: DateTime.DateTime, now: DateTime.DateTime): string => {
  const passed = DateTime.distance(time, now);

  if (Duration.isLessThan(passed, NO_TIME)) {
    return 'just now';
  }

  if (Duration.isLessThan(passed, HOURS_TAKE_OVER)) {
    return `${Math.round(Duration.toMinutes(passed))} minutes ago`;
  }

  if (Duration.isLessThan(passed, DAYS_TAKE_OVER)) {
    return `${Math.round(Duration.toHours(passed))} hours ago`;
  }

  return `${Math.round(Duration.toDays(passed))} days ago`;
};
