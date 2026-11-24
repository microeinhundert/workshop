import { Schema, Struct } from 'effect';

import { type ListingStart, ListingStartSchema } from '#src/features/generations/model/listing-start.ts';

/**
 * Which images the library shows besides all of them: only the favorites.
 */
export const LibraryFilterSchema = Schema.Literal('favorites');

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
 * The filter a library query names, absent while the library shows all images.
 */
export type LibraryFilter = LibraryQuery['filter'];

/**
 * Where the page a library query names starts, whichever images it shows.
 */
export const libraryStart = (query: LibraryQuery): ListingStart => {
  return Struct.omit(query, ['filter']);
};
