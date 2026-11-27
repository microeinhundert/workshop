import { Duration, Option } from 'effect';

/**
 * How many times a preview that fails to load is tried again before it shows its fallback.
 */
const RETRIES = 8;

/**
 * The pause before the first retry, which each later one stretches by {@link GROWTH}.
 */
const FIRST_PAUSE = Duration.seconds(1);

/**
 * How much longer each pause is than the one before it.
 */
const GROWTH = 1.5;

/**
 * The pause before a preview that failed after `retries` retries is tried again: a second, then half as long again each
 * time (the Remix kit's `Schedule.exponential(1 second, 1.5)` up to eight times), or none once the retries are spent.
 */
export const retryDelay = (retries: number) => {
  if (retries >= RETRIES) {
    return Option.none<Duration.Duration>();
  }

  return Option.some(Duration.times(FIRST_PAUSE, GROWTH ** retries));
};
