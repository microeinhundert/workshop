import { Duration, Effect, Predicate, Schedule } from 'effect';

/**
 * How many times a platform call is tried before a transient failure counts as one that needs a person.
 */
export const TRANSIENT_TRIES = 5;

/**
 * The pause before the first retry, doubled before each next one: 2, 4, 8 and 16 seconds, half a minute in all.
 */
const FIRST_PAUSE = Duration.seconds(2);

/**
 * Retries a platform call while it fails with the given transient failure's tag, backing off exponentially, at most
 * {@link TRANSIENT_TRIES} tries in all; any other failure ends it at once, and the last transient one passes through
 * for the service to turn into its own actionable failure.
 */
export const retryTransient = (tag: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.retry(effect, {
      schedule: Schedule.exponential(FIRST_PAUSE),
      times: TRANSIENT_TRIES - 1,
      while: (failure) => {
        return Predicate.isTagged(failure, tag);
      },
    });
  };
};
