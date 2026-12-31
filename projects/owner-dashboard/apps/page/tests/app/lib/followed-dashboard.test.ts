import { assert, describe, it } from '@effect/vitest';
import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Array, Clock, Duration, Effect, Fiber, Function, Layer, Option, Stream, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { followedDashboard } from '#src/app/lib/followed-dashboard.ts';
import { Collection, documentsOf } from '#src/shared/model/collection.ts';
import { CollectionLost } from '#src/shared/model/document-store-failures.ts';
import { DocumentStore, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * A store whose log gives these documents, one list after another, and is lost then. It has nothing else.
 */
const storeOf = (...lists: readonly (readonly StoredDocument[])[]) => {
  return Layer.succeed(
    DocumentStore,
    DocumentStore.of({
      change: Function.constant(Effect.void),
      follow: (collection) => {
        if (collection !== 'log') {
          return Stream.empty;
        }

        const lost = CollectionLost.make({
          cause: new Error('The database is gone.'),
          collection,
        });

        return Stream.concat(Stream.fromIterable(lists), Stream.fail(lost));
      },
    }),
  );
};

/**
 * A document of the log.
 */
const stored = (id: string, fields: StoredDocument['fields']): StoredDocument => {
  return {
    fields,
    id: DocumentIdSchema.make(id),
  };
};

describe('The followed dashboard', () => {
  it.effect('shows each change, and then that the collection is lost', () => {
    return Effect.gen(function* () {
      const store = storeOf(
        [],
        [
          stored('a', {
            text: 'Started',
          }),
        ],
      );

      const states = yield* followedDashboard.pipe(Stream.provide(store), Stream.runCollect);

      assert.deepStrictEqual(
        Array.map(states, ({ log }) => {
          return log;
        }),
        [
          Collection.Loading(),
          Collection.Loaded({
            documents: [],
          }),
          Collection.Loaded({
            documents: [
              {
                at: Option.none(),
                id: DocumentIdSchema.make('a'),
                links: [],
                text: Option.some('Started'),
              },
            ],
          }),
          Collection.Failed(),
        ],
      );
    });
  });

  it.effect('leaves out what is no document and keeps the others', () => {
    return Effect.gen(function* () {
      const store = storeOf([
        stored('broken', null),
        stored('list', []),
        stored('whole', {
          text: 'Merged',
        }),
      ]);

      const first = yield* followedDashboard.pipe(Stream.provide(store), Stream.drop(1), Stream.runHead);

      const ids = Option.map(first, ({ log }) => {
        return Array.map(documentsOf(log), Struct.get('id'));
      });

      assert.deepStrictEqual(ids, Option.some([DocumentIdSchema.make('whole')]));
    });
  });

  it.effect('goes on with the others where one collection breaks', () => {
    return Effect.gen(function* () {
      const store = Layer.succeed(
        DocumentStore,
        DocumentStore.of({
          change: Function.constant(Effect.void),
          follow: (collection) => {
            if (collection !== 'log') {
              return Stream.succeed([]);
            }

            return Stream.die(new Error('No list of documents.'));
          },
        }),
      );

      const last = yield* followedDashboard.pipe(Stream.provide(store), Stream.runLast);

      assert.deepStrictEqual(
        last,
        Option.some({
          decisions: Collection.Loaded({
            documents: [],
          }),
          log: Collection.Failed(),
          merges: Collection.Loaded({
            documents: [],
          }),
          sessions: Collection.Loaded({
            documents: [],
          }),
          status: Collection.Loaded({
            documents: [],
          }),
          streams: Collection.Loaded({
            documents: [],
          }),
          tasks: Collection.Loaded({
            documents: [],
          }),
        }),
      );
    });
  });

  it.effect('counts as lost what does not answer for 12 seconds, and shows what comes later', () => {
    return Effect.gen(function* () {
      const early = Stream.concat(Stream.succeed([]), Stream.never);
      const late = Effect.succeed([]).pipe(Effect.delay(Duration.seconds(20)), Stream.fromEffect);

      const store = Layer.succeed(
        DocumentStore,
        DocumentStore.of({
          change: Function.constant(Effect.void),
          follow: (collection) => {
            if (collection !== 'log') {
              return early;
            }

            return late;
          },
        }),
      );

      const states = followedDashboard.pipe(
        Stream.provide(store),
        Stream.takeUntil(({ log }) => {
          return Collection.$is('Loaded')(log);
        }),
        Stream.mapEffect(({ log, merges }) => {
          return Effect.map(Clock.currentTimeMillis, (time) => {
            return `${time / 1000} s: ${log._tag}, ${merges._tag}`;
          });
        }),
        Stream.runCollect,
      );

      const following = yield* forkUntilSleeping(states, Duration.seconds(12));
      yield* TestClock.adjust(Duration.seconds(30));
      const told = yield* Fiber.join(following);

      assert.deepStrictEqual(Array.dedupe(told), ['0 s: Loading, Loading', '0 s: Loading, Loaded', '12 s: Failed, Loaded', '20 s: Loaded, Loaded']);
    });
  });
});
