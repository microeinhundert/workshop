import { Clock, Deferred, Duration, Effect, Function, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How many turns of the scheduler a sleep must stay pending before the effect counts as waiting on it: enough for the
 * fibers the effect runs beside it, such as the work a timeout bounds, to settle, so a timer of finished work does not
 * count.
 */
const SETTLING_TURNS = 16;

/**
 * How long, on the real clock, `forkUntilSleeping` waits for the timer before it fails the test, well within a test's
 * own timeout.
 */
const WAIT_LIMIT = Duration.seconds(10);

/**
 * The sleep of the test clock, which counts in `pending` each sleep no longer than `within` from its start until it
 * ends.
 */
const countedSleep = (clock: TestClock.TestClock, pending: MutableRef.MutableRef<number>, within: Duration.Duration) => {
  return (duration: Duration.Duration) => {
    if (Duration.isGreaterThan(duration, within)) {
      return clock.sleep(duration);
    }

    return Effect.acquireUseRelease(
      Effect.sync(() => {
        MutableRef.increment(pending);
      }),
      () => {
        return clock.sleep(duration);
      },
      () => {
        return Effect.sync(() => {
          MutableRef.decrement(pending);
        });
      },
    );
  };
};

/**
 * The test clock, which counts in `pending` the sleeps of an effect no longer than `within` until they end. It keeps
 * every method of the test clock, so the effect may still read the live clock with `TestClock.withLive`.
 */
const watchedClock = (clock: TestClock.TestClock, pending: MutableRef.MutableRef<number>, within: Duration.Duration): TestClock.TestClock => {
  return {
    adjust: (duration) => {
      return clock.adjust(duration);
    },
    currentTimeMillis: clock.currentTimeMillis,
    currentTimeMillisUnsafe: () => {
      return clock.currentTimeMillisUnsafe();
    },
    currentTimeNanos: clock.currentTimeNanos,
    currentTimeNanosUnsafe: () => {
      return clock.currentTimeNanosUnsafe();
    },
    monotonicTimeNanos: clock.monotonicTimeNanos,
    monotonicTimeNanosUnsafe: () => {
      return clock.monotonicTimeNanosUnsafe();
    },
    setTime: (timestamp) => {
      return clock.setTime(timestamp);
    },
    sleep: countedSleep(clock, pending, within),
    withLive: (live) => {
      return clock.withLive(live);
    },
  };
};

/**
 * Forks an effect that runs on the test clock and gives its fiber once the effect waits on a timer, so a test moves the
 * clock only once the timer it moves past exists: a deadline that starts after real file-system or process work starts
 * at an unknown real time, and `TestClock.adjust` run before it moves past nothing. The effect waits on a timer once one
 * of its sleeps (no longer than `within`, when given) stays pending while the scheduler runs everything else it can; a
 * timer of work that finishes meanwhile does not count, but one of work that waits on real I/O does: where the effect
 * starts timers no longer than `within` for other work before the deadline's, a stand-in that signals when the
 * deadline's work starts stays the way to wait. The fiber is given at once when the effect ends first. When no such
 * timer is pending within `limit` on the real clock, the test fails with a defect naming the timer it waited for.
 *
 * The turn counting is a documented limit of Effect 4.1.6, whose `TestClock` (like 4.1.7) exposes no pending sleeps, so
 * the wrapper cannot tell two equal timers apart. Effect 4.2.0 adds `TestClock.stateUnsafe()`, which returns the clock's
 * `timestamp` and its `sleeps` (each deadline with the `Latch` its fiber waits on, soonest first); adopting it means
 * upgrading Effect, and `watchedClock` then has to carry `stateUnsafe` too.
 */
export const forkUntilSleeping = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>, within: Duration.Duration = Duration.infinity, limit: Duration.Duration = WAIT_LIMIT) {
  const clock = yield* TestClock.testClockWith(Effect.succeed);
  const pending = MutableRef.make(0);
  const ended = yield* Deferred.make<void>();

  const fiber = yield* effect.pipe(Effect.ensuring(Deferred.succeed(ended, undefined)), Effect.provideService(Clock.Clock, watchedClock(clock, pending, within)), Effect.forkChild);

  /**
   * Whether, after the scheduler ran everything else it could, the effect waits on a timer or has ended.
   */
  const settled = Effect.yieldNow.pipe(
    Effect.repeat({
      times: SETTLING_TURNS,
    }),
    Effect.andThen(Deferred.isDone(ended)),
    Effect.map((done) => {
      return done || MutableRef.get(pending) > 0;
    }),
  );

  yield* Effect.repeat(settled, {
    until: Function.identity<boolean>,
  }).pipe(
    Effect.timeoutOrElse({
      duration: limit,
      orElse: () => {
        return Effect.die(`forkUntilSleeping: no sleep of at most ${Duration.format(within)} was pending after ${Duration.format(limit)} of real time`);
      },
    }),
    TestClock.withLive,
  );

  return fiber;
});
