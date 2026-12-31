import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Effect, Option, pipe, Record, type Schema, Stream, Struct, SubscriptionRef } from 'effect';

import { ChangeRefused } from '#src/shared/model/document-store-failures.ts';
import { type DocumentChange, DocumentStore, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * Documents by their ID, by the collection they are in.
 */
export type StoredCollections = {
  readonly [Collection in string]: {
    readonly [Name in string]: Schema.JsonObject;
  };
};

/**
 * The documents of a collection as a store hands them out.
 */
const documentsIn = (collections: StoredCollections, collection: string): readonly StoredDocument[] => {
  return pipe(
    Record.get(collections, collection),
    Option.map(Record.toEntries),
    Option.getOrElse(Array.empty<readonly [string, Schema.JsonObject]>),
    Array.map(([id, fields]) => {
      return {
        fields,
        id: DocumentIdSchema.make(id),
      };
    }),
  );
};

/**
 * The documents after a change.
 */
const changedDocuments = (collections: StoredCollections, { collection, fields, id }: DocumentChange): StoredCollections => {
  const documents = collections[collection] ?? {};

  return Struct.assign(collections, {
    [collection]: Struct.assign(documents, {
      [id]: Struct.assign(documents[id] ?? {}, fields),
    }),
  });
};

/**
 * A store in memory. It saves every change, or none where it is asked to refuse them.
 */
export const makeInMemoryStore = Effect.fn('makeInMemoryStore')(function* (initial: StoredCollections, refusesChanges: boolean) {
  const stored = yield* SubscriptionRef.make(initial);

  return DocumentStore.of({
    change: (change) => {
      if (refusesChanges) {
        return ChangeRefused.make({
          cause: new Error('The example refuses every change.'),
          collection: change.collection,
        });
      }

      return SubscriptionRef.update(stored, (collections) => {
        return changedDocuments(collections, change);
      });
    },
    follow: (collection) => {
      return Stream.map(SubscriptionRef.changes(stored), (collections) => {
        return documentsIn(collections, collection);
      });
    },
  });
});
