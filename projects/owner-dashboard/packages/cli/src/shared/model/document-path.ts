import { type CollectionName, CollectionNameSchema, type DocumentId, DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Schema, SchemaGetter } from 'effect';

/**
 * Where a document is stored: its collection and its ID.
 */
const PathPartsSchema = Schema.TemplateLiteralParser([CollectionNameSchema, '/', DocumentIdSchema.check(Schema.isPattern(/^[\w\-~:@+][\w\-.~:@+]*$/u))]);

/**
 * Reads where a document is stored from a text.
 */
export const DocumentPathSchema = Schema.String.pipe(
  Schema.decodeTo(PathPartsSchema, {
    decode: SchemaGetter.passthroughSupertype(),
    encode: SchemaGetter.passthroughSubtype(),
  }),
);

/**
 * Where a document is stored: its collection and its ID.
 */
export type DocumentPath = typeof DocumentPathSchema.Type;

/**
 * Where a document is stored, as the database takes it.
 */
export const documentPath = (collection: CollectionName, id: DocumentId): string => {
  return `${collection}/${id}`;
};
