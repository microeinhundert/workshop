import { Clock, Duration, Effect } from 'effect';

import { POLL_CHECK_INTERVAL } from '#src/features/generations/model/polling-policy.ts';

/**
 * Nanoseconds per millisecond, for deriving the nanosecond readings of a millisecond clock.
 */
const NANOS_PER_MILLI = 1_000_000;

/**
 * Waits until the Worker's pending work has settled: a timer callback runs only after every promise continuation
 * that is already queued, such as the provider's answer to a call whose deadline is about to start ticking. The
 * Worker runs on its own runtime, so no Effect primitive can observe that it went idle; the event loop's ordering of
 * timers after microtasks is the only signal, and the one millisecond of real time is its cost.
 */
const SETTLED = Clock.Clock.defaultValue().sleep(Duration.millis(1));

/**
 * A test-owned time source: the current millisecond, read effectfully and synchronously, and how sleeping advances it.
 */
interface ControlledTime {
  readonly now: Effect.Effect<number>;
  readonly nowUnsafe: () => number;
  readonly sleep: (duration: Duration.Duration) => Effect.Effect<void>;
}

/**
 * Test-owned time of a Worker that polls: the current millisecond, and how sleeping advances or awaits it.
 */
export interface PollingClock {
  readonly now: () => number;
  readonly sleep: (ms: number) => Effect.Effect<void>;
}

/**
 * Converts a millisecond reading into nanoseconds.
 */
const toNanos = (millis: number) => {
  return BigInt(Math.round(millis * NANOS_PER_MILLI));
};

/**
 * An Effect `Clock` driven by a test-owned time source, provided wherever Studio reads time or sleeps.
 *
 * Effect's `TestClock` does not replace it. Its suites assert on the exact sleeps the polling loop takes and the time
 * it ends at, and let a timer wake at an arbitrary late instant; `TestClock` neither exposes its sleeps nor stops at
 * the moment a sleeper finishes, because `adjust` only waits for fibers on its own tracking scheduler, while the
 * polling loop suspends on storage promises and the Worker runs on its own runtime and scheduler.
 */
export const controlledClock = (time: ControlledTime): Clock.Clock => {
  /**
   * The current reading in nanoseconds, read synchronously.
   */
  const nanosUnsafe = () => {
    return toNanos(time.nowUnsafe());
  };

  const nanos = Effect.map(time.now, toNanos);

  return {
    currentTimeMillis: time.now,
    currentTimeMillisUnsafe: time.nowUnsafe,
    currentTimeNanos: nanos,
    currentTimeNanosUnsafe: nanosUnsafe,
    monotonicTimeNanos: nanos,
    monotonicTimeNanosUnsafe: nanosUnsafe,
    sleep: time.sleep,
  };
};

/**
 * Sleeps on the test-owned polling clock once the pending work has settled, like a virtual clock that advances
 * only when nothing else can run. A timer interrupted before then, such as the deadline of a provider call that
 * already answered, never reaches the clock; deadlines longer than the polling interval never elapse at all.
 */
const pollingSleep = (clock: PollingClock) => {
  return (duration: Duration.Duration) => {
    if (Duration.isGreaterThan(duration, POLL_CHECK_INTERVAL)) {
      return Effect.never;
    }

    return Effect.andThen(SETTLED, () => {
      return clock.sleep(Duration.toMillis(duration));
    });
  };
};

/**
 * The Effect clock of a Worker whose polling a test drives through a polling clock.
 */
export const workerPollingClock = (clock: PollingClock) => {
  return controlledClock({
    now: Effect.sync(clock.now),
    nowUnsafe: clock.now,
    sleep: pollingSleep(clock),
  });
};
