import { Context, type Effect, Schema, type Stream } from 'effect';

import type { ChangeRefused, CollectionLost } from '#src/shared/model/document-store-failures.ts';

/**
 * The ID a document is stored under, which its writer chose.
 */
export const DocumentIdSchema = Schema.String.pipe(Schema.brand('DocumentId'));

/**
 * The ID a document is stored under.
 */
export type DocumentId = typeof DocumentIdSchema.Type;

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
 * Fields of a document that change. The others stay as they are.
 */
export interface DocumentChange {
  readonly collection: string;
  readonly fields: Schema.JsonObject;
  readonly id: DocumentId;
}

/**
 * What the page asks of the store.
 */
interface Documents {
  /**
   * Changes a document. Whoever follows its collection gets it again.
   */
  readonly change: (change: DocumentChange) => Effect.Effect<void, ChangeRefused>;
  /**
   * All documents of a collection, now and again after each change.
   */
  readonly follow: (collection: string) => Stream.Stream<readonly StoredDocument[], CollectionLost>;
}

/**
 * Where the documents of the page are kept.
 */
export class DocumentStore extends Context.Service<DocumentStore, Documents>()('@microeinhundert/owner-dashboard-page/shared/model/document-store/DocumentStore') {}
