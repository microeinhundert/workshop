import { DateTime, Option } from 'effect';

/**
 * A moment of the invented dashboard.
 */
export const exampleMoment = (time: string): DateTime.Utc => {
  return Option.getOrThrow(DateTime.make(time)).pipe(DateTime.toUtc);
};

/**
 * The time on the clock of every story: a spring morning.
 */
export const EXAMPLE_NOW: DateTime.Zoned = Option.getOrThrow(
  DateTime.makeZoned('2026-04-15T09:30:00Z', {
    timeZone: 'Europe/Berlin',
  }),
);
