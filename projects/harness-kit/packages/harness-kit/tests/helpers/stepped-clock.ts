import { type Clock, Effect, Function } from 'effect';

/**
 * What a clock reads each time it is asked.
 */
interface ClockReadings {
  /**
   * The nanoseconds that went by.
   */
  readonly monotonic: Function.LazyArg<bigint>;
  /**
   * The time of day, in milliseconds.
   */
  readonly wall: Function.LazyArg<number>;
}

/**
 * A clock that reads what the given functions say, for a test in which the time of day and the time that goes by part,
 * which `TestClock` moves together, or in which time goes by as it is read. Nothing that sleeps on it wakes.
 */
export const steppedClock = ({ monotonic, wall }: ClockReadings): Clock.Clock => {
  /**
   * The time of day in nanoseconds.
   */
  const wallNanos = () => {
    return globalThis.BigInt(wall()) * 1_000_000n;
  };

  return {
    currentTimeMillis: Effect.sync(wall),
    currentTimeMillisUnsafe: wall,
    currentTimeNanos: Effect.sync(wallNanos),
    currentTimeNanosUnsafe: wallNanos,
    monotonicTimeNanos: Effect.sync(monotonic),
    monotonicTimeNanosUnsafe: monotonic,
    sleep: Function.constant(Effect.never),
  };
};
