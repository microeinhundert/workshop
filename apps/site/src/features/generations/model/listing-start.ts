import { Predicate, Schema } from 'effect';

import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';

/**
 * Where a page of a listing starts: after the cursor it names, or at the newest entry when it names none.
 */
export const ListingStartSchema = Schema.Struct({
  cursor: Schema.optionalKey(ListingCursorSchema),
});

/**
 * Where a page of a listing starts.
 */
export type ListingStart = typeof ListingStartSchema.Type;

/**
 * Whether a page of a listing starts at the newest entry, so it needs no link back to the newest.
 */
export const startsAtNewest = (start: ListingStart) => {
  return Predicate.isUndefined(start.cursor);
};
