import { Array, DateTime, Duration, Function, Number, Option, pipe, Record, Schema, String } from 'effect';

/**
 * A timestamp as a file name carries it: `%Y%m%d%H%M%S` in UTC, fourteen digits.
 */
const TIMESTAMP = /^(?<year>\d{4})(?<month>\d{2})(?<day>\d{2})(?<hour>\d{2})(?<minute>\d{2})(?<second>\d{2})$/u;

/**
 * The parts of a time a timestamp names, compared after the round trip.
 */
const PART_NAMES = Schema.Literals(['year', 'month', 'day', 'hour', 'minute', 'second']).literals;

/**
 * The UTC time a `%Y%m%d%H%M%S` timestamp names; none for text that is no such timestamp or names no real time (month
 * 13 or 31 February, which a calendar would roll over into the next month).
 */
export const parseTimestamp = (text: string) => {
  return pipe(
    Option.fromNullishOr(TIMESTAMP.exec(text)?.groups),
    Option.flatMap((groups) => {
      return Option.all(
        Record.fromIterableWith(PART_NAMES, (name) => {
          return [name, Number.parse(groups[name] ?? '')];
        }),
      );
    }),
    Option.flatMap((parts) => {
      return Option.filter(DateTime.make(parts), (time) => {
        const back = DateTime.toPartsUtc(time);

        return Array.every(PART_NAMES, (name) => {
          return back[name] === parts[name];
        });
      });
    }),
  );
};

/**
 * Formats a UTC time as a `%Y%m%d%H%M%S` timestamp.
 */
export const formatTimestamp = (time: DateTime.DateTime) => {
  return pipe(DateTime.formatIso(time), String.replaceAll(/[-:T]/gu, ''), String.slice(0, 14));
};

/**
 * Whether a time lies within the given window of now, either side.
 */
export const withinWindow = (time: DateTime.DateTime, now: DateTime.DateTime, window: Duration.Duration) => {
  const distance = Math.abs(DateTime.toEpochMillis(time) - DateTime.toEpochMillis(now));

  return Duration.isLessThanOrEqualTo(Duration.millis(distance), window);
};

/**
 * The timestamp text a file name carries by the given pattern: its first capture group, else the whole match; none
 * when the name does not match.
 */
export const timestampText = (pattern: RegExp, name: string) => {
  return pipe(
    Option.fromNullishOr(pattern.exec(name)),
    Option.map((match) => {
      return Option.getOrElse(Option.fromNullishOr(match[1]), Function.constant(match[0]));
    }),
  );
};
