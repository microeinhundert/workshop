import { causeProblem } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Schema, Stream } from 'effect';

import type { Dashboard } from '#src/app/dashboard.ts';
import { LogFieldsSchema } from '#src/features/log/model/log-entry.ts';
import { Collection } from '#src/shared/model/collection.ts';
import type { CollectionLost } from '#src/shared/model/document-store-failures.ts';
import { DocumentStore, type ReadDocument, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * Reads the documents of one kind. One that cannot be read at all is left out.
 */
const documentReader = <Fields extends object, Encoded>(schema: Schema.Codec<Fields, Encoded>) => {
  const readFields = Schema.decodeUnknownOption(schema);

  /**
   * Reads one of them.
   */
  const readDocument = ({ fields, id }: StoredDocument) => {
    return Option.map(readFields(fields), (read): ReadDocument<Fields> => {
      return {
        ...read,
        id,
      };
    });
  };

  return (documents: readonly StoredDocument[]): Collection<ReadDocument<Fields>> => {
    return Collection.Loaded({
      documents: Array.getSomes(Array.map(documents, readDocument)),
    });
  };
};

/**
 * What the page has of a collection that is lost.
 */
const lostCollection = ({ cause, collection }: CollectionLost) => {
  return Effect.logWarning('collection_lost').pipe(
    Effect.annotateLogs({
      collection,
      problem: causeProblem(cause),
    }),
    Effect.as(Collection.Failed()),
    Stream.fromEffect,
  );
};

/**
 * Follows a collection for as long as the store gives it.
 */
const followedCollection = <Fields extends object, Encoded>(name: string, schema: Schema.Codec<Fields, Encoded>) => {
  return Stream.unwrap(
    DocumentStore.useSync((documentStore) => {
      return documentStore.follow(name).pipe(Stream.map(documentReader(schema)), Stream.catchTag('CollectionLost', lostCollection));
    }),
  );
};

/**
 * The dashboard, again after each change of what is stored.
 */
export const followedDashboard: Stream.Stream<Dashboard, never, DocumentStore> = Stream.map(followedCollection('log', LogFieldsSchema), (log) => {
  return {
    log,
  };
});
