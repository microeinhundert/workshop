import { Duration } from 'effect';

/**
 * The step a package's lint time is rounded to: a tenth of a second tells the slow package of a sweep apart, and the
 * milliseconds and nanoseconds below it are noise.
 */
const TIME_STEP = Duration.millis(100);

/**
 * The time a package's lint took, rounded to {@link TIME_STEP} (`36s 300ms`).
 */
export const roughElapsed = (elapsed: Duration.Duration) => {
  const step = Duration.toMillis(TIME_STEP);

  return Duration.format(Duration.millis(Math.round(Duration.toMillis(elapsed) / step) * step));
};
