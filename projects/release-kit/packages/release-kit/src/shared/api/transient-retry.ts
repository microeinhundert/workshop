import { Duration, Effect, Schedule, Schema } from 'effect';
import { HttpClient } from 'effect/http';

/**
 * How many times a platform call is tried before a transient failure counts as one that needs a person.
 */
export const TRANSIENT_TRIES = 5;

/**
 * How long a request may wait for its answer's headers, and for its body, before it counts as one GitHub or the
 * registry did not answer.
 */
export const REQUEST_TIMEOUT = Duration.seconds(30);

/**
 * The longest pause a platform may ask for (`Retry-After`, a rate limit's reset) that release-kit waits out; one that
 * asks for longer gives up at once, for a rerun.
 */
export const LONGEST_WAIT = Duration.minutes(1);

/**
 * The pauses between tries: two seconds before the first retry, doubled before each next one (2, 4, 8 and 16 seconds,
 * half a minute in all).
 */
export const TRANSIENT_PAUSES = Schedule.exponential(Duration.seconds(2));

/**
 * The pauses between tries of an HTTP request: {@link TRANSIENT_PAUSES}, each at least as long as the server's
 * `Retry-After` asks (which `HttpClient.retryTransient` honours), giving up where it asks for longer than
 * {@link LONGEST_WAIT}.
 */
export const HTTP_PAUSES = TRANSIENT_PAUSES.pipe(Schedule.while(HttpClient.retryAfterAtMost(LONGEST_WAIT)));

/**
 * Retries a platform call while it fails with the given transient failure, backing off on {@link TRANSIENT_PAUSES}, at
 * most {@link TRANSIENT_TRIES} tries in all; any other failure ends it at once, and the last transient one passes
 * through for the service to turn into its own actionable failure.
 */
export const retryTransient = (transient: Schema.Top) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.retry(effect, {
      schedule: TRANSIENT_PAUSES,
      times: TRANSIENT_TRIES - 1,
      while: Schema.is(transient),
    });
  };
};
