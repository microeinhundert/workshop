import { Clock, Duration, Effect, Function, MutableRef } from 'effect';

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
 * only a step back (`TestClock.setTime`) moves the time of day alone. Nothing that sleeps on this clock wakes, unless
 * it is given another clock's sleep.
 */
export const steppedClock = ({ monotonic, wall }: ClockReadings, sleep: Clock.Clock['sleep'] = Function.constant(Effect.never)): Clock.Clock => {
  /**
   * The time of day in nanoseconds.
   */
  const wallNanos = () => {
    return BigInt(wall()) * 1_000_000n;
  };

  return {
    currentTimeMillis: Effect.sync(wall),
    currentTimeMillisUnsafe: wall,
    currentTimeNanos: Effect.sync(wallNanos),
    currentTimeNanosUnsafe: wallNanos,
    monotonicTimeNanos: Effect.sync(monotonic),
    monotonicTimeNanosUnsafe: monotonic,
    sleep,
  };
};

/**
 * How far the time of day moves each time it is read under {@link withRunawayWall}.
 */
const WALL_STEP = Duration.hours(1);

/**
 * Runs an effect on its own clock, whose time goes by and whose sleeps wake as before, while the time of day jumps an
 * hour ahead each time it is read, as it does once where a machine's clock is set: what measures time by the time of
 * day finds hours gone by.
 */
export const withRunawayWall = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
  return Clock.clockWith((clock) => {
    const reads = MutableRef.make(0);

    const jumping = steppedClock(
      {
        monotonic: () => {
          return clock.monotonicTimeNanosUnsafe();
        },
        wall: () => {
          return clock.currentTimeMillisUnsafe() + MutableRef.getAndIncrement(reads) * Duration.toMillis(WALL_STEP);
        },
      },
      (duration) => {
        return clock.sleep(duration);
      },
    );

    return Effect.provideService(effect, Clock.Clock, jumping);
  });
};
