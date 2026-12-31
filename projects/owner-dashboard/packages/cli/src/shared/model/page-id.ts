import { Schema } from 'effect';

/**
 * The ID of an artifact, by which the tools of a session know it.
 */
export const PageIdSchema = Schema.String.check(Schema.isUUID()).pipe(Schema.brand('PageId'));

/**
 * The ID of an artifact, by which the tools of a session know it.
 */
export type PageId = typeof PageIdSchema.Type;
