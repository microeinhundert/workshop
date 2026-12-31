import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Fiber, Function, Layer, Option, Predicate, Queue, Result, type Schema, Stream } from 'effect';

import { layerClaude } from '#src/shared/api/claude-document-store.ts';
import { type DocumentChange, type DocumentId, DocumentIdSchema, DocumentStore } from '#src/shared/model/document-store.ts';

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
  const changes = yield* Queue.unbounded<DocumentChange>();
  const ends = yield* Queue.unbounded<string>();

  const database = {
    collection: (name: string) => {
      return {
        doc: (id: DocumentId) => {
          return {
            update: (fields: Schema.JsonObject) => {
              Queue.offerUnsafe(changes, {
                collection: name,
                fields,
                id,
              });

              return Promise.resolve();
            },
          };
        },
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
    changes,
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

/**
 * An objection to a decision.
 */
const CHANGE: DocumentChange = {
  collection: 'decisions',
  fields: {
    objected: true,
  },
  id: DocumentIdSchema.make('weight'),
};

/**
 * Saves the objection.
 */
const CHANGING = DocumentStore.use((documentStore) => {
  return documentStore.change(CHANGE);
});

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

  it.effect('says that the collection is lost where the database refuses to stop following it, too', () => {
    return Effect.gen(function* () {
      const database = {
        collection: Function.constant({
          doc: Function.constant({
            update: Function.constant(Promise.resolve()),
          }),
          onSnapshot: (_onNext: Followed['onNext'], onError: Followed['onError']) => {
            onError({
              code: 'unavailable',
              message: 'The database is gone.',
            });

            return () => {
              throw new Error('Nothing to stop.');
            };
          },
        }),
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

  it.effect('saves the fields of a change, and no others', () => {
    return Effect.gen(function* () {
      const { changes, database } = yield* makeDatabase;
      const services = yield* Layer.build(layerClaude(Function.constant(Promise.resolve(database))));

      yield* Effect.provideContext(CHANGING, services);

      const saved = yield* Queue.take(changes);

      assert.deepStrictEqual(saved, CHANGE);
    });
  });

  it.effect.each([
    {
      ask: Function.constant(Promise.resolve(null)),
      what: 'there is no database',
    },
    {
      ask: Function.constant(
        Promise.resolve({
          collection: () => {
            throw new Error('Not allowed.');
          },
        }),
      ),
      what: 'the database refuses it',
    },
    {
      ask: Function.constant(
        Promise.resolve({
          collection: Function.constant({
            doc: Function.constant({
              update: () => {
                return Promise.reject(new Error('Offline.'));
              },
            }),
            onSnapshot: Function.constant(Function.constVoid),
          }),
        }),
      ),
      what: 'the database cannot save it',
    },
  ])('says that a change is not saved where $what', ({ ask }) => {
    return Effect.gen(function* () {
      const services = yield* Layer.build(layerClaude(ask));
      const refused = yield* CHANGING.pipe(Effect.provideContext(services), Effect.flip);

      assert.strictEqual(refused.collection, 'decisions');
    });
  });
});
