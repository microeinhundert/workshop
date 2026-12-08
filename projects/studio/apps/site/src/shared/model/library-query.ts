import { Function, Option, Schema, Struct } from 'effect';

import { LibraryFilterSchema } from '#src/shared/model/library-filter.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';

/**
 * Where a page of the library's images starts and, optionally, the words their prompts must hold: what a library
 * listing reads, whichever images it lists.
 */
export const LibraryStartSchema = Schema.Struct({
  ...ListingStartSchema.fields,
  search: Schema.optionalKey(LibrarySearchSchema),
});

/**
 * Where a page of the library's images starts, and the words their prompts must hold.
 */
export type LibraryStart = typeof LibraryStartSchema.Type;

/**
 * What a library URL's query names: where its page starts, the words the prompts of its images must hold and,
 * optionally, the filter of the images it shows.
 */
export const LibraryQuerySchema = Schema.Struct({
  ...LibraryStartSchema.fields,
  filter: Schema.optionalKey(LibraryFilterSchema),
});

/**
 * What a library URL's query names.
 */
export type LibraryQuery = typeof LibraryQuerySchema.Type;

/**
 * Whether two library queries name the same page: the same start, search and filter.
 */
export const isSameLibraryQuery = Schema.toEquivalence(LibraryQuerySchema);

/**
 * Where the page a library query names starts and the words its images' prompts must hold, whichever images it shows.
 */
export const libraryStart = (query: LibraryQuery): LibraryStart => {
  return Struct.omit(query, ['filter']);
};

/**
 * The library query of the page that starts after a cursor, or at the newest image without one, showing the images the
 * given query shows.
 */
export const libraryQueryAt = (query: LibraryQuery, cursor: ListingCursor | undefined): LibraryQuery => {
  const unstarted = Struct.omit(query, ['cursor']);

  return Option.match(Option.fromUndefinedOr(cursor), {
    onNone: Function.constant(unstarted),
    onSome: (after) => {
      return Struct.assign(unstarted, {
        cursor: after,
      });
    },
  });
};
