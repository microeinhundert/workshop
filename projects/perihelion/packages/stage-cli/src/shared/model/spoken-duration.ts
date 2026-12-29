import { Duration, Number } from 'effect';

/**
 * How long something took, in words of whole seconds, rounded up to one at least: `1s`, `11m 2s`.
 */
export const spokenDuration = (took: Duration.Duration) => {
  return Duration.format(Duration.seconds(Number.max(Math.ceil(Duration.toSeconds(took)), 1)));
};
