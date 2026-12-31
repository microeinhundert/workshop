import { Schema } from 'effect';

import { MomentSchema } from '#src/shared/model/moment.ts';
import { readableKey } from '#src/shared/model/readable.ts';
import { startsBeforeItEnds, TimeSpanSchema } from '#src/shared/model/time-span.ts';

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
  resetsAt: readableKey(MomentSchema),
});

/**
 * What a session found at its last check, as it is stored.
 */
export const StatusFieldsSchema = Schema.Struct({
  checkedAt: readableKey(MomentSchema),
  line: readableKey(LineSchema),
  usage: readableKey(UsageSchema),
});
