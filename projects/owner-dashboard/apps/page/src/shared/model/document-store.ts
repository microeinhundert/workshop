import { Context, Schema, type Stream } from 'effect';

import type { CollectionLost } from '#src/shared/model/document-store-failures.ts';

/**
 * The ID a document is stored under, which its writer chose.
 */
export const DocumentIdSchema = Schema.String.pipe(Schema.brand('DocumentId'));

/**
 * The ID a document is stored under.
 */
type DocumentId = typeof DocumentIdSchema.Type;

/**
 * A document as the store hands it out, before it is read.
 */
export interface StoredDocument {
  readonly fields: Schema.Json;
  readonly id: DocumentId;
}

/**
 * What was read of a document, with its ID.
 */
export type ReadDocument<Fields> = Fields & {
  readonly id: DocumentId;
};

/**
 * What the page asks of the store.
 */
interface Documents {
  /**
   * All documents of a collection, now and again after each change.
   */
  readonly follow: (collection: string) => Stream.Stream<readonly StoredDocument[], CollectionLost>;
}

/**
 * Where the documents of the page are kept.
 */
export class DocumentStore extends Context.Service<DocumentStore, Documents>()('@microeinhundert/owner-dashboard-page/shared/model/document-store/DocumentStore') {}
