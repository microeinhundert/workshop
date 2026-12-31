import { DateTime, Duration, Schema } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';
import { readableKey } from '#src/shared/model/readable.ts';
import { startsBeforeItEnds, TimeSpanSchema } from '#src/shared/model/time-span.ts';

/**
 * Six checks missed: a session looks every half hour.
 */
const STALE_AFTER = Duration.hours(3);

/**
 * When everything that is planned is likely to be done.
 */
const LineSchema = Schema.Struct({
  ...TimeSpanSchema.fields,
  note: readableKey(Schema.NonEmptyString),
}).check(startsBeforeItEnds);

/**
 * How much of the weekly budget is used.
 */
const UsageSchema = Schema.Struct({
  note: readableKey(Schema.NonEmptyString),
  percent: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
});

/**
 * What a session found at its last check, as it is stored.
 */
export const StatusFieldsSchema = Schema.Struct({
  checkedAt: readableKey(Schema.DateTimeUtcFromString),
  line: readableKey(LineSchema),
  usage: readableKey(UsageSchema),
});

/**
 * What a session found at its last check.
 */
export type Status = ReadDocument<typeof StatusFieldsSchema.Type>;

/**
 * Whether the last check is too long ago to be trusted.
 */
export const isStale = (checkedAt: DateTime.Utc, now: DateTime.Zoned): boolean => {
  return Duration.isGreaterThan(DateTime.distance(checkedAt, now), STALE_AFTER);
};
