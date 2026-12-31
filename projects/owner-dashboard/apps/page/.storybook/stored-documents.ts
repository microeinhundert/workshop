import { Array, Layer, Option, pipe, Record, type Schema, Stream } from 'effect';

import { DocumentIdSchema, DocumentStore, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * Documents by their ID, by the collection they are in.
 */
export type StoredCollections = {
  readonly [Key in string]: {
    readonly [name: string]: Schema.Json;
  };
};

/**
 * The documents of a collection as a store hands them out.
 */
const documentsIn = (collections: StoredCollections, collection: string): readonly StoredDocument[] => {
  return pipe(
    Record.get(collections, collection),
    Option.map(Record.toEntries),
    Option.getOrElse(Array.empty<readonly [string, Schema.Json]>),
    Array.map(([id, fields]) => {
      return {
        fields,
        id: DocumentIdSchema.make(id),
      };
    }),
  );
};

/**
 * A store in memory that gives what it is made of, and again whenever that changes.
 */
export const layerInMemory = (changes: Stream.Stream<StoredCollections>): Layer.Layer<DocumentStore> => {
  return Layer.succeed(
    DocumentStore,
    DocumentStore.of({
      follow: (collection) => {
        return Stream.map(changes, (collections) => {
          return documentsIn(collections, collection);
        });
      },
    }),
  );
};
