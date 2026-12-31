import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Layer, Option, Stream, Struct } from 'effect';

import { followedDashboard } from '#src/app/lib/followed-dashboard.ts';
import { Collection, documentsOf } from '#src/shared/model/collection.ts';
import { CollectionLost } from '#src/shared/model/document-store-failures.ts';
import { DocumentIdSchema, DocumentStore, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * A store whose every collection gives these documents, one list after another, and is lost then.
 */
const storeOf = (...lists: readonly (readonly StoredDocument[])[]) => {
  return Layer.succeed(
    DocumentStore,
    DocumentStore.of({
      follow: (collection) => {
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

      const first = yield* followedDashboard.pipe(Stream.provide(store), Stream.runHead);

      const ids = Option.map(first, ({ log }) => {
        return Array.map(documentsOf(log), Struct.get('id'));
      });

      assert.deepStrictEqual(ids, Option.some([DocumentIdSchema.make('whole')]));
    });
  });
});
