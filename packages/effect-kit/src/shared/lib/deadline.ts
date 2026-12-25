import { Clock, Duration, Effect, Schedule } from 'effect';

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

/**
 * Ends a schedule once the limit has gone by since its run began, before the first try of the effect it repeats or
 * retries: `Schedule.spaced(interval).pipe(forAtMost(limit))`. Each run of the schedule has the whole limit. The time
 * is looked at after each try, so a try under way at the limit is not cut off, and one more may start up to the
 * schedule's delay past it. `Schedule.upTo({ duration })` and `Schedule.during` measure by the time of day, which is
 * set forward and back while a program runs.
 */
export const forAtMost = (limit: Duration.Duration) => {
  return <Output, Input, Failure, Services>(schedule: Schedule.Schedule<Output, Input, Failure, Services>): Schedule.Schedule<Output, Input, Failure, Services> => {
    return Schedule.fromStep(
      Effect.flatMap(deadlineAfter(limit), (deadline) => {
        return Schedule.toStep(
          Schedule.while(schedule, () => {
            return Effect.map(timeLeft(deadline), Duration.isPositive);
          }),
        );
      }),
    );
  };
};
