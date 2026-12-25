import { Clock, Duration, Effect } from 'effect';

/**
 * When the time a piece of work was given is up: the limit it was given and the moment it started, a reading of the
 * monotonic clock. The reading means nothing in another process or on another clock (a deadline made on `TestClock` is
 * asked on it), and whether the time a suspended machine sleeps counts depends on the runtime.
 */
export interface Deadline {
  readonly limit: Duration.Duration;
  readonly startedAt: bigint;
}

/**
 * The deadline of work that starts now and may take as long as the limit.
 */
export const deadlineAfter = (limit: Duration.Duration): Effect.Effect<Deadline> => {
  return Effect.map(Clock.monotonicTimeNanos, (startedAt) => {
    return {
      limit,
      startedAt,
    };
  });
};

/**
 * The time left until a deadline: zero from the moment it has passed.
 */
export const timeLeft = (deadline: Deadline): Effect.Effect<Duration.Duration> => {
  return Effect.map(Clock.monotonicTimeNanos, (now) => {
    return Duration.max(Duration.zero, Duration.subtract(deadline.limit, Duration.nanos(now - deadline.startedAt)));
  });
};
