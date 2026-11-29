import { Clock, DateTime, Effect, Layer, Schema, String } from 'effect';

/**
 * Nanoseconds per millisecond, for shifting the nanosecond readings by a millisecond offset.
 */
const NANOS_PER_MILLI = 1_000_000n;

/**
 * Decodes the instant a development clock starts at from its ISO 8601 string.
 */
const decodeStart = Schema.decodeUnknownEffect(Schema.DateTimeUtcFromString);

/**
 * The clock `underlying` reads, shifted by `offsetMillis`: wall-clock readings move by the offset and advance as the
 * underlying clock does, while monotonic readings and sleeps stay the underlying clock's, since they measure elapsed
 * time.
 */
export const shiftedClock = (underlying: Clock.Clock, offsetMillis: number): Clock.Clock => {
  const offsetNanos = BigInt(offsetMillis) * NANOS_PER_MILLI;

  return {
    currentTimeMillis: Effect.map(underlying.currentTimeMillis, (millis) => {
      return millis + offsetMillis;
    }),
    currentTimeMillisUnsafe: () => {
      return underlying.currentTimeMillisUnsafe() + offsetMillis;
    },
    currentTimeNanos: Effect.map(underlying.currentTimeNanos, (nanos) => {
      return nanos + offsetNanos;
    }),
    currentTimeNanosUnsafe: () => {
      return underlying.currentTimeNanosUnsafe() + offsetNanos;
    },
    monotonicTimeNanos: underlying.monotonicTimeNanos,
    monotonicTimeNanosUnsafe: () => {
      return underlying.monotonicTimeNanosUnsafe();
    },
    sleep: (duration) => {
      return underlying.sleep(duration);
    },
  };
};

/**
 * A clock that reads `start` when the layer is built and advances from there with the clock it replaces, so the
 * dates the Worker stamps are the same on every day while "now" still moves for the timing that compares against it.
 */
export const clockStartingAt = (start: DateTime.Utc) => {
  return Layer.effect(
    Clock.Clock,
    Effect.gen(function* () {
      const underlying = yield* Clock.Clock;
      const now = yield* underlying.currentTimeMillis;

      return shiftedClock(underlying, DateTime.toEpochMillis(start) - now);
    }),
  );
};

/**
 * The Worker's clock for the `STUDIO_CLOCK_START` define of `studioClock` (`@studio/vite-plugins`): the real clock for
 * an empty start, as every build and every run without the variable has, and a clock starting at the given instant
 * under `vp dev` with it, as browser testing's capture and verify runs set.
 */
export const devClockLayer = (start: string) => {
  if (String.isEmpty(start)) {
    return Layer.empty;
  }

  return decodeStart(start).pipe(Effect.orDie, Effect.map(clockStartingAt), Layer.unwrap);
};
