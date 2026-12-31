import { Duration } from 'effect';

/**
 * Where hours take over from minutes.
 */
const MINUTES_PER_HOUR = 60;

/**
 * Tells how long something takes, to the minute.
 */
export const durationWords = (duration: Duration.Duration): string => {
  const minutes = Math.round(Duration.toMinutes(duration));

  if (minutes < MINUTES_PER_HOUR) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;

  if (rest === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${rest} min`;
};
