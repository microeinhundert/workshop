import type { CollectionName, DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Context, type Effect, type Schema, type Stream } from 'effect';

import type { ChangeRefused, CollectionLost } from '#src/shared/model/document-store-failures.ts';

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
  readonly collection: CollectionName;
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
  readonly follow: (collection: CollectionName) => Stream.Stream<readonly StoredDocument[], CollectionLost>;
}

/**
 * Where the documents of the page are kept.
 */
export class DocumentStore extends Context.Service<DocumentStore, Documents>()('@microeinhundert/owner-dashboard-page/shared/model/document-store/DocumentStore') {}
