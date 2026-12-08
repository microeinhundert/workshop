import { Option, pipe, Record, Tuple } from 'effect';

import type { LibraryQuery } from '#src/shared/model/library-query.ts';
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
 * The library page the query names: the newest images, or those after a cursor, all of them or only the favorites,
 * narrowed to the prompts that hold the searched words.
 */
export const libraryPageHref = (query: LibraryQuery) => {
  return StudioRoute.print(
    StudioRoute.Library({
      search: query,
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
