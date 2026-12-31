import { DateTime, Schema } from 'effect';

import { MomentSchema } from '#src/shared/model/moment.ts';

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
  from: MomentSchema,
  to: MomentSchema,
}).check(startsBeforeItEnds);

/**
 * When something is expected, from the earliest time to the latest.
 */
export type TimeSpan = typeof TimeSpanSchema.Type;
