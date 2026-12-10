import { Clock, DateTime, Effect, Layer, Schema, String } from 'effect';

/**
 * Nanoseconds per millisecond, for shifting the nanosecond readings by a millisecond offset.
 */
const NANOS_PER_MILLI = 1_000_000n;

/**
 * Decodes an instant of the development clock from its ISO 8601 string.
 */
const decodeInstant = Schema.decodeUnknownEffect(Schema.DateTimeUtcFromString);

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
 * A clock that reads `start` at the instant the clock it replaces reads `anchor`, and advances from there with it:
 * every runtime built with the same two instants reads one continuous clock, whenever it is built, so the dates the
 * Worker stamps are the same on every day while "now" still moves for the timing that compares against it.
 */
export const clockStartingAt = (start: DateTime.Utc, anchor: DateTime.Utc) => {
  return Layer.effect(
    Clock.Clock,
    Effect.map(Clock.Clock, (underlying) => {
      return shiftedClock(underlying, DateTime.toEpochMillis(start) - DateTime.toEpochMillis(anchor));
    }),
  );
};

/**
 * The clock of a start and the instant the dev server started, decoded from their ISO 8601 strings.
 */
const devClock = Effect.fnUntraced(function* (start: string, serverStartedAt: string) {
  const instant = yield* decodeInstant(start);
  const anchor = yield* decodeInstant(serverStartedAt);

  return clockStartingAt(instant, anchor);
});

/**
 * The Worker's clock for the `STUDIO_CLOCK_START` and `STUDIO_SERVER_STARTED_AT` defines of `studioClockPlugin`
 * (`@microeinhundert/studio-vite-plugins`): the real clock for an empty start, as every build and every run without the
 * variable has, and under `vp dev` with it, as browser testing's capture and verify runs set, a clock that read the
 * start when the dev server started, so a reload of the Worker, which builds a new runtime, keeps the clock where it
 * was.
 */
export const devClockLayer = (start: string, serverStartedAt: string) => {
  if (String.isEmpty(start)) {
    return Layer.empty;
  }

  return devClock(start, serverStartedAt).pipe(Effect.orDie, Layer.unwrap);
};
