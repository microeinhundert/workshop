import { Option, pipe, Record, Struct, Tuple } from 'effect';

import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * A search of one entry that is present only when its value is, since a search key is absent rather than undefined.
 */
const optionalSearch = <Key extends string, Value>(key: Key, value: undefined | Value) => {
  return pipe(
    Option.fromNullishOr(value),
    Option.map((present) => {
      return Tuple.make(key, present);
    }),
    Option.toArray,
    Record.fromEntries,
  );
};

/**
 * The library page that starts after a cursor, or at the newest image, showing all images or only the favorites.
 */
export const libraryPageHref = (filter: LibraryFilter, cursor?: ListingCursor) => {
  return StudioRoute.print(
    StudioRoute.Library({
      search: Struct.assign(optionalSearch('cursor', cursor), optionalSearch('filter', filter)),
    }),
  );
};

/**
 * The groups page that starts after a cursor, or at the newest group.
 */
export const groupsPageHref = (cursor?: ListingCursor) => {
  return StudioRoute.print(
    StudioRoute.Groups({
      search: optionalSearch('cursor', cursor),
    }),
  );
};
