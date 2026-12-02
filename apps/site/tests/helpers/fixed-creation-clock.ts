import { Clock, DateTime, Effect, Function, Layer } from 'effect';

/**
 * The clock layer of a Worker whose time reads as the given instant, so what it stamps on a record it creates, such as a
 * group's creation day, is the same on every day the test runs; sleeping stays real.
 */
export const fixedCreationClock = (instant: string) => {
  const real = Clock.Clock.defaultValue();
  const millis = DateTime.toEpochMillis(DateTime.makeUnsafe(instant));
  const nanos = BigInt(millis) * 1_000_000n;

  return Layer.succeed(
    Clock.Clock,
    Clock.Clock.of({
      currentTimeMillis: Effect.succeed(millis),
      currentTimeMillisUnsafe: Function.constant(millis),
      currentTimeNanos: Effect.succeed(nanos),
      currentTimeNanosUnsafe: Function.constant(nanos),
      monotonicTimeNanos: Effect.succeed(nanos),
      monotonicTimeNanosUnsafe: Function.constant(nanos),
      sleep: (duration) => {
        return real.sleep(duration);
      },
    }),
  );
};
