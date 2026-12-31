import { Schema } from 'effect';

/**
 * The ID a document is stored under, which its writer chose.
 */
export const DocumentIdSchema = Schema.String.pipe(Schema.brand('DocumentId'));

/**
 * The ID a document is stored under.
 */
export type DocumentId = typeof DocumentIdSchema.Type;
