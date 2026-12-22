import { Duration, Effect, Predicate } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How long, on the real clock, a test waits for something real before it fails: less than the five seconds Vitest gives
 * a test by default, so that a reader sees the defect, which names what was waited for, and not a bare timeout.
 */
export const REAL_WAIT_LIMIT = Duration.seconds(4);

/**
 * Runs an effect on the real clock, where the test has a test clock; a test without one (`it.live`, a suite with
 * `excludeTestServices`) runs on the real clock already.
 */
const onRealClock = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
  return TestClock.testClockWith((clock) => {
    // `testClockWith` hands over the clock of the context, whether it is a test clock or not.
    if (!Predicate.hasProperty(clock, 'withLive')) {
      return effect;
    }

    return clock.withLive(effect);
  });
};

/**
 * Runs an exchange with something real, such as a server or a child process, on the real clock, also in a test of the
 * test clock, and fails the test with a defect that names it where it has not ended within the limit, four seconds
 * where none is given: the deadlines of the code under test never pass on a test clock nobody moves on, so an exchange
 * that hangs would end as Vitest's own timeout. The effect itself sees the real clock too; a fiber forked before keeps
 * its own, so joining one bounds the join and leaves the fiber on the test clock.
 */
export const inRealTime = (exchange: string, limit: Duration.Duration = REAL_WAIT_LIMIT) => {
  return <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
    return effect.pipe(
      Effect.timeoutOrElse({
        duration: limit,
        orElse: () => {
          return Effect.die(`${exchange} did not end within ${Duration.format(limit)} of real time`);
        },
      }),
      onRealClock,
    );
  };
};
