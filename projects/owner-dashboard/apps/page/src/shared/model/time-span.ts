import { DateTime, Duration, Schema } from 'effect';

import { clockTime, isSameDay, LOCALE } from '#src/shared/model/clock.ts';

/**
 * A longer span is told in parts of the day, since a clock time would promise too much.
 */
const LONGEST_CLOCK_SPAN = Duration.hours(3);

/**
 * Refuses a span whose ends are swapped.
 */
export const startsBeforeItEnds = Schema.makeFilter(({ from, to }: { readonly from: DateTime.Utc; readonly to: DateTime.Utc }) => {
  return DateTime.isLessThanOrEqualTo(from, to) || 'a span that ends before it starts';
});

/**
 * When something is expected, from the earliest time to the latest.
 */
export const TimeSpanSchema = Schema.Struct({
  from: Schema.DateTimeUtcFromString,
  to: Schema.DateTimeUtcFromString,
}).check(startsBeforeItEnds);

/**
 * When something is expected, from the earliest time to the latest.
 */
export type TimeSpan = typeof TimeSpanSchema.Type;

/**
 * How a person calls the day of a time.
 */
const dayName = (time: DateTime.Zoned, now: DateTime.Zoned) => {
  if (isSameDay(time, now)) {
    return 'today';
  }

  const tomorrow = DateTime.add(now, {
    days: 1,
  });

  if (isSameDay(time, tomorrow)) {
    return 'tomorrow';
  }

  return DateTime.format(time, {
    day: 'numeric',
    locale: LOCALE,
    month: 'long',
  });
};

/**
 * How a person calls the part of the day of a time.
 */
const partOfDay = (time: DateTime.Zoned) => {
  const hour = DateTime.getPart(time, 'hour');

  if (hour < 6) {
    return 'night';
  }

  if (hour < 12) {
    return 'morning';
  }

  if (hour < 18) {
    return 'afternoon';
  }

  return 'evening';
};

/**
 * A part of today.
 */
const partOfToday = (part: string) => {
  if (part !== 'night') {
    return `this ${part}`;
  }

  return 'tonight';
};

/**
 * A part of another day. The night belongs to the day it ends in, so it is called early.
 */
const partOfAnotherDay = (day: string, part: string) => {
  if (part !== 'night') {
    return `${day} ${part}`;
  }

  return `early ${day}`;
};

/**
 * A time to within a few hours.
 */
const roughTime = (time: DateTime.Zoned, now: DateTime.Zoned) => {
  const part = partOfDay(time);

  if (isSameDay(time, now)) {
    return partOfToday(part);
  }

  return partOfAnotherDay(dayName(time, now), part);
};

/**
 * Tells a span in parts of the day.
 */
const roughSpan = (from: DateTime.Zoned, to: DateTime.Zoned, now: DateTime.Zoned) => {
  const start = roughTime(from, now);
  const end = roughTime(to, now);

  if (start === end) {
    return start;
  }

  return `${start} to ${end}`;
};

/**
 * Tells a span where the reader is, as exactly as it is short.
 */
export const spanWords = (span: TimeSpan, now: DateTime.Zoned): string => {
  if (DateTime.isLessThan(span.to, now)) {
    return 'later than expected';
  }

  const from = DateTime.setZone(span.from, now.zone);
  const to = DateTime.setZone(span.to, now.zone);
  const isShort = DateTime.isLessThanOrEqualTo(to, DateTime.addDuration(from, LONGEST_CLOCK_SPAN));

  if (isShort && isSameDay(from, to)) {
    return `${dayName(from, now)}, ${clockTime(from)} to ${clockTime(to)}`;
  }

  return roughSpan(from, to, now);
};
