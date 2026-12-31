import { causeProblem } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Option, Schema, Stream, Tuple } from 'effect';

import type { Dashboard } from '#src/app/dashboard.ts';
import { DecisionFieldsSchema } from '#src/features/decisions/model/decision.ts';
import { LogFieldsSchema } from '#src/features/log/model/log-entry.ts';
import { SessionFieldsSchema } from '#src/features/map/model/session.ts';
import { WorkStreamFieldsSchema } from '#src/features/map/model/work-stream.ts';
import { MergeFieldsSchema } from '#src/features/merges/model/merge.ts';
import { StatusFieldsSchema } from '#src/features/overview/model/status.ts';
import { TaskFieldsSchema } from '#src/features/tasks/model/task.ts';
import { Collection } from '#src/shared/model/collection.ts';
import { CollectionLost } from '#src/shared/model/document-store-failures.ts';
import { DocumentStore, type ReadDocument, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * How long the page waits for the first documents of a collection.
 */
const LONGEST_WAIT = Duration.seconds(12);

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
 * Counts a collection as lost that says nothing for too long: a frame that nobody
 * answers for would leave the page waiting for ever. What still arrives later is shown.
 */
const endingTheWait = (collection: string) => {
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
const followedCollection = <Fields extends object, Encoded>(name: string, schema: Schema.Codec<Fields, Encoded>) => {
  return Stream.unwrap(
    DocumentStore.useSync((documentStore) => {
      return documentStore.follow(name).pipe(
        Stream.map(documentReader(schema)),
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
  followedCollection('decisions', DecisionFieldsSchema),
  followedCollection('log', LogFieldsSchema),
  followedCollection('merges', MergeFieldsSchema),
  followedCollection('sessions', SessionFieldsSchema),
  followedCollection('status', StatusFieldsSchema),
  followedCollection('streams', WorkStreamFieldsSchema),
  followedCollection('tasks', TaskFieldsSchema),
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
