import { causeProblem } from '@microeinhundert/effect-kit';
import { COLLECTION_FIELDS, type CollectionName } from '@microeinhundert/owner-dashboard-documents';
import { Array, Duration, Effect, Function, Option, Schema, Stream, Tuple } from 'effect';

import type { Dashboard } from '#src/app/dashboard.ts';
import { Collection } from '#src/shared/model/collection.ts';
import { CollectionLost } from '#src/shared/model/document-store-failures.ts';
import { DocumentStore, type ReadDocument, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * How long the page waits for the first documents of a collection.
 */
const LONGEST_WAIT = Duration.seconds(12);

/**
 * Reads the documents of a collection. One that cannot be read at all is left out.
 */
const documentReader = <Name extends CollectionName>(collection: Name) => {
  const readFields = Schema.decodeUnknownOption(COLLECTION_FIELDS.get(collection));

  /**
   * Reads one of them.
   */
  const readDocument = ({ fields, id }: StoredDocument) => {
    return Option.map(readFields(fields), (read): ReadDocument<(typeof COLLECTION_FIELDS.entries)[Name]['Type']> => {
      return {
        ...read,
        id,
      };
    });
  };

  return (documents: readonly StoredDocument[]): Collection<ReadDocument<(typeof COLLECTION_FIELDS.entries)[Name]['Type']>> => {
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
 * Counts a collection as lost that says nothing for too long: a frame that nobody
 * answers for would leave the page waiting for ever. What still arrives later is shown.
 */
const endingTheWait = (collection: CollectionName) => {
  return <Item, Error, Requirements>(followed: Stream.Stream<Collection<Item>, Error, Requirements>) => {
    const patienceEnds = Effect.succeedNone.pipe(Effect.delay(LONGEST_WAIT), Stream.fromEffect);

    return followed.pipe(
      Stream.map(Option.some),
      Stream.merge(patienceEnds, {
        haltStrategy: 'left',
      }),
      Stream.mapAccumEffect(
        Function.constFalse,
        Effect.fnUntraced(function* (hasAnswered, arrived) {
          if (Option.isSome(arrived)) {
            return Tuple.make(true, [arrived.value]);
          }

          if (hasAnswered) {
            return Tuple.make(true, []);
          }

          yield* Effect.logWarning('collection_silent').pipe(
            Effect.annotateLogs({
              collection,
            }),
          );

          return Tuple.make(false, [Collection.Failed()]);
        }),
      ),
    );
  };
};

/**
 * Follows a collection, which is loading at first, for as long as the store gives it.
 */
const followedCollection = <Name extends CollectionName>(name: Name) => {
  return Stream.unwrap(
    DocumentStore.useSync((documentStore) => {
      return documentStore.follow(name).pipe(
        Stream.map(documentReader(name)),
        Stream.catchTag('CollectionLost', lostCollection),
        // A defect in one collection would end the others with it.
        Stream.catchDefect((defect) => {
          return lostCollection(
            CollectionLost.make({
              cause: defect,
              collection: name,
            }),
          );
        }),
        endingTheWait(name),
        Stream.prepend([Collection.Loading()]),
      );
    }),
  );
};

/**
 * The dashboard, at once and again after each change of what is stored. No collection waits for another one.
 */
export const followedDashboard: Stream.Stream<Dashboard, never, DocumentStore> = Stream.zipLatestAll(
  followedCollection('decisions'),
  followedCollection('log'),
  followedCollection('merges'),
  followedCollection('sessions'),
  followedCollection('status'),
  followedCollection('streams'),
  followedCollection('tasks'),
).pipe(
  Stream.map(([decisions, log, merges, sessions, status, streams, tasks]) => {
    return {
      decisions,
      log,
      merges,
      sessions,
      status,
      streams,
      tasks,
    };
  }),
);
