import { Schema } from 'effect';

/**
 * Which images the library shows besides all of them: only the favorites.
 */
export const LibraryFilterSchema = Schema.Literal('favorites');

/**
 * The filter a library URL names, absent while the library shows all images.
 */
export type LibraryFilter = typeof LibraryFilterSchema.Type | undefined;
