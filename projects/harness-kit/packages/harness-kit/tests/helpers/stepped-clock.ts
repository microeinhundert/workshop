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
 * A clock that reads what the given functions say, for a test in which the time of day jumps forward and no time goes
 * by, or in which time goes by as it is read. `TestClock` does neither: it moves both readings forward together, and
 * only a step back (`TestClock.setTime`) moves the time of day alone. Nothing that sleeps on this clock wakes.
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
