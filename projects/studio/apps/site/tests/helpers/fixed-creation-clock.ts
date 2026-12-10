import { Clock, DateTime, Effect, Function, Layer } from 'effect';

import { controlledClock } from '#tests/helpers/controlled-clock.ts';

/**
 * The clock layer of a Worker whose time reads as the given instant, so what it stamps on a record it creates, such as
 * a group's creation day, is the same on every day the test runs; sleeping stays real.
 */
export const fixedCreationClock = (instant: string) => {
  const real = Clock.Clock.defaultValue();
  const millis = DateTime.toEpochMillis(DateTime.makeUnsafe(instant));

  return Layer.succeed(
    Clock.Clock,
    controlledClock({
      now: Effect.succeed(millis),
      nowUnsafe: Function.constant(millis),
      sleep: (duration) => {
        return real.sleep(duration);
      },
    }),
  );
};
