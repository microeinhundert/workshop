import { Schema, Struct } from 'effect';

import { LibraryFilterSchema } from '#src/shared/model/library-filter.ts';
import { type ListingStart, ListingStartSchema } from '#src/shared/model/listing-start.ts';

/**
 * What a library URL's query names: where its page starts and, optionally, the filter of the images it shows.
 */
export const LibraryQuerySchema = Schema.Struct({
  ...ListingStartSchema.fields,
  filter: Schema.optionalKey(LibraryFilterSchema),
});

/**
 * What a library URL's query names.
 */
export type LibraryQuery = typeof LibraryQuerySchema.Type;

/**
 * Whether two library queries name the same page: the same start and the same filter.
 */
export const isSameLibraryQuery = Schema.toEquivalence(LibraryQuerySchema);

/**
 * Where the page a library query names starts, whichever images it shows.
 */
export const libraryStart = (query: LibraryQuery): ListingStart => {
  return Struct.omit(query, ['filter']);
};
