import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Fiber, Function, Option, Predicate, Queue, Result, type Schema, Stream } from 'effect';

import { layerClaude } from '#src/shared/api/claude-document-store.ts';
import { DocumentIdSchema, DocumentStore } from '#src/shared/model/document-store.ts';

/**
 * What the page handed to the database to follow a collection.
 */
interface Followed {
  readonly onError: (error: { readonly code: string; readonly message: string }) => void;
  readonly onNext: (snapshot: {
    readonly docs: readonly {
      readonly data: () => Schema.Json;
      readonly id: string;
    }[];
  }) => void;
}

/**
 * A database that tells the test who follows it, and who stops.
 */
const makeDatabase = Effect.gen(function* () {
  const follows = yield* Queue.unbounded<Followed>();
  const ends = yield* Queue.unbounded<string>();

  const database = {
    collection: (name: string) => {
      return {
        onSnapshot: (onNext: Followed['onNext'], onError: Followed['onError']) => {
          Queue.offerUnsafe(follows, {
            onError,
            onNext,
          });

          return () => {
            Queue.offerUnsafe(ends, name);
          };
        },
      };
    },
  };

  return {
    database,
    ends,
    follows,
  };
});

/**
 * Follows the log of the store.
 */
const followedLog = Stream.unwrap(
  DocumentStore.useSync((documentStore) => {
    return documentStore.follow('log');
  }),
);

describe('The database of an artifact as a store', () => {
  it.effect('hands out every snapshot, and stops following once nobody listens', () => {
    return Effect.gen(function* () {
      const { database, ends, follows } = yield* makeDatabase;
      const running = yield* followedLog.pipe(Stream.take(2), Stream.provide(layerClaude(Function.constant(Promise.resolve(database)))), Stream.runCollect, Effect.forkChild);
      const { onNext } = yield* Queue.take(follows);

      onNext({
        docs: [],
      });
      onNext({
        docs: [
          {
            data: Function.constant({
              text: 'Merged',
            }),
            id: 'a',
          },
        ],
      });

      const given = yield* Fiber.join(running);
      const ended = yield* Queue.take(ends);

      assert.deepStrictEqual(given, [
        [],
        [
          {
            fields: {
              text: 'Merged',
            },
            id: DocumentIdSchema.make('a'),
          },
        ],
      ]);
      assert.strictEqual(ended, 'log');
    });
  });

  it.effect('says that the collection is lost, after what it had given', () => {
    return Effect.gen(function* () {
      const { database, follows } = yield* makeDatabase;
      const running = yield* followedLog.pipe(Stream.provide(layerClaude(Function.constant(Promise.resolve(database)))), Stream.result, Stream.runCollect, Effect.forkChild);
      const { onError, onNext } = yield* Queue.take(follows);

      onNext({
        docs: [],
      });
      onError({
        code: 'unavailable',
        message: 'The database is gone.',
      });

      const [given, lost] = yield* Fiber.join(running);

      assert.deepStrictEqual(given, Result.succeed(Array.empty()));
      assert.isTrue(Predicate.isNotUndefined(lost) && Result.isFailure(lost) && lost.failure.collection === 'log');
    });
  });

  it.effect.each([
    {
      ask: () => {
        return Promise.resolve(null);
      },
      what: 'there is no database',
    },
    {
      ask: () => {
        return Promise.reject(new Error('Not signed in.'));
      },
      what: 'the database is refused',
    },
  ])('says that every collection is lost where $what', ({ ask }) => {
    return Effect.gen(function* () {
      const lost = yield* followedLog.pipe(Stream.provide(layerClaude(ask)), Stream.runDrain, Effect.flip);

      assert.strictEqual(lost.collection, 'log');
    });
  });

  it.effect('says that the collection is lost where the database refuses to follow it', () => {
    return Effect.gen(function* () {
      const database = {
        collection: () => {
          throw new Error('No such collection.');
        },
      };

      const lost = yield* followedLog.pipe(Stream.provide(layerClaude(Function.constant(Promise.resolve(database)))), Stream.runDrain, Effect.flip);

      assert.strictEqual(lost.collection, 'log');
    });
  });

  it.effect('leaves out only the document that cannot be handed out', () => {
    return Effect.gen(function* () {
      const { database, follows } = yield* makeDatabase;
      const running = yield* followedLog.pipe(Stream.provide(layerClaude(Function.constant(Promise.resolve(database)))), Stream.runHead, Effect.forkChild);
      const { onNext } = yield* Queue.take(follows);

      onNext({
        docs: [
          {
            data: () => {
              throw new Error('Not readable.');
            },
            id: 'broken',
          },
          {
            data: Function.constant({}),
            id: 'whole',
          },
        ],
      });

      const given = yield* Fiber.join(running);

      assert.deepStrictEqual(
        given,
        Option.some([
          {
            fields: {},
            id: DocumentIdSchema.make('whole'),
          },
        ]),
      );
    });
  });
});
