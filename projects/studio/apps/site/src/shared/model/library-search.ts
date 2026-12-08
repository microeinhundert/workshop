import { Schema } from 'effect';

/**
 * Longest search of the library accepted, in characters: far above any words a person types to find a prompt, and a
 * bound on what a request makes the database compare every prompt of the user with.
 */
export const MAX_LIBRARY_SEARCH_LENGTH = 100;

/**
 * The words the library searches the prompts of its images for: the text a person typed without the blanks around
 * it, never empty nor longer than {@link MAX_LIBRARY_SEARCH_LENGTH}.
 */
export const LibrarySearchSchema = Schema.Trim.pipe(Schema.check(Schema.isNonEmpty(), Schema.isMaxLength(MAX_LIBRARY_SEARCH_LENGTH)), Schema.brand('LibrarySearch'));

/**
 * The words the library searches the prompts of its images for.
 */
export type LibrarySearch = typeof LibrarySearchSchema.Type;
