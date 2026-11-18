import { type Clock, type Duration, Effect } from 'effect';

/**
 * Nanoseconds per millisecond, for deriving the nanosecond readings of a millisecond clock.
 */
const NANOS_PER_MILLI = 1_000_000;

/**
 * A test-owned time source: the current millisecond, read effectfully and synchronously, and how sleeping advances it.
 */
export interface TestTime {
  readonly now: Effect.Effect<number>;
  readonly nowUnsafe: () => number;
  readonly sleep: (duration: Duration.Duration) => Effect.Effect<void>;
}

/**
 * Converts a millisecond reading into nanoseconds.
 */
const toNanos = (millis: number) => {
  return BigInt(Math.round(millis * NANOS_PER_MILLI));
};

/**
 * An Effect `Clock` driven by a test-owned time source, provided wherever Studio reads time or sleeps.
 */
export const testClock = (time: TestTime): Clock.Clock => {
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
