import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';
import { RpcTest } from 'effect/rpc';

import { MAX_COLLECTION_MEMBERS, MAX_COLLECTIONS } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { StudioRpcs } from '#src/shared/model/rpc/studio-rpcs.ts';
import { handlersLayer } from '#tests/helpers/rpc-handlers-layer.ts';
import { SUMMER_ID, WINTER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The snapshot the tests put in collections.
 */
const ADA = commonsSnapshotTakenOn(1, '2026-05-01');

/**
 * The id of a collection that was never made.
 */
const MISSING = SnapshotCollectionIdSchema.make('missing');

/**
 * The client of the handlers, with Summer streets and Winter lights made.
 */
const clientWithCollections = Effect.gen(function* () {
  const client = yield* RpcTest.makeClient(StudioRpcs);

  yield* client.CreateSnapshotCollection({
    id: SUMMER_ID,
    name: 'Summer streets',
  });

  yield* client.CreateSnapshotCollection({
    id: WINTER_ID,
    name: 'Winter lights',
  });

  return client;
});

layer(handlersLayer, {
  buildPerTest: true,
})('Studio RPC handlers for snapshot collections', (it) => {
  it.effect('fail an addition to a collection that does not exist as not found', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;

      const failure = yield* client
        .AddToSnapshotCollection({
          collectionId: MISSING,
          snapshot: ADA,
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('fail an addition to a collection that keeps the most snapshots there may be as a validation failure', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;

      yield* Effect.forEach(
        Array.range(1, MAX_COLLECTION_MEMBERS),
        (pageId) => {
          return client.AddToSnapshotCollection({
            collectionId: SUMMER_ID,
            snapshot: commonsSnapshotTakenOn(pageId, '2026-05-01'),
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const failure = yield* client
        .AddToSnapshotCollection({
          collectionId: SUMMER_ID,
          snapshot: commonsSnapshotTakenOn(MAX_COLLECTION_MEMBERS + 1, '2026-05-01'),
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });

  it.effect('list the collections that were made', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;

      const { collections } = yield* client.ListSnapshotCollections();

      assert.deepStrictEqual(
        Array.map(collections, (collection) => {
          return [collection.name, collection.size];
        }),
        [
          ['Winter lights', 0],
          ['Summer streets', 0],
        ],
      );
    });
  });

  it.effect('list a snapshot with its attribution record in every collection it was added to, adding it twice to one', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;

      yield* client.AddToSnapshotCollection({
        collectionId: SUMMER_ID,
        snapshot: ADA,
      });
      yield* client.AddToSnapshotCollection({
        collectionId: SUMMER_ID,
        snapshot: ADA,
      });
      yield* client.AddToSnapshotCollection({
        collectionId: WINTER_ID,
        snapshot: ADA,
      });

      const summer = yield* client.ListSnapshotCollectionMembers({
        id: SUMMER_ID,
      });

      const { memberships } = yield* client.ListSnapshotMemberships({
        snapshotId: ADA.id,
      });

      assert.deepStrictEqual(
        Array.map(summer.members, (member) => {
          return [member.snapshot.id, member.snapshot.creator];
        }),
        [[ADA.id, 'Ada Example']],
      );
      assert.lengthOf(memberships, 2);
    });
  });

  it.effect('leave the favorite and the other collection when a snapshot is removed from one', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;
      yield* client.FavoriteSnapshot({
        snapshot: ADA,
      });
      yield* client.AddToSnapshotCollection({
        collectionId: SUMMER_ID,
        snapshot: ADA,
      });
      yield* client.AddToSnapshotCollection({
        collectionId: WINTER_ID,
        snapshot: ADA,
      });

      yield* client.RemoveFromSnapshotCollection({
        collectionId: SUMMER_ID,
        snapshotId: ADA.id,
      });

      const { memberships } = yield* client.ListSnapshotMemberships({
        snapshotId: ADA.id,
      });

      const { favorites } = yield* client.ListSnapshotFavorites();

      assert.deepStrictEqual(memberships, [
        {
          collectionId: WINTER_ID,
          snapshotId: ADA.id,
        },
      ]);
      assert.lengthOf(favorites, 1);
    });
  });

  it.effect('refuse the creation of a collection past the most a person may keep', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      yield* Effect.forEach(
        Array.range(1, MAX_COLLECTIONS),
        (number) => {
          return client.CreateSnapshotCollection({
            id: SnapshotCollectionIdSchema.make(`c${number}`),
            name: `Collection ${number}`,
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const failure = yield* client
        .CreateSnapshotCollection({
          id: MISSING,
          name: 'One too many',
        })
        .pipe(Effect.flip);

      const { collections } = yield* client.ListSnapshotCollections();

      assert.deepStrictEqual([failure._tag, failure.message, collections.length], ['ValidationError', 'You can keep at most 200 collections', MAX_COLLECTIONS]);
    });
  });

  it.effect('rename a collection and answer it', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;

      const renamed = yield* client.RenameSnapshotCollection({
        id: SUMMER_ID,
        name: 'Long days',
      });

      assert.strictEqual(renamed.name, 'Long days');
    });
  });

  it.effect('refuse to rename a collection that is none', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;

      const failure = yield* client
        .RenameSnapshotCollection({
          id: MISSING,
          name: 'Nothing',
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('refuse the members of a collection that is none', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;

      const failure = yield* client
        .ListSnapshotCollectionMembers({
          id: MISSING,
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('delete a collection with its snapshots and keep the favorites', () => {
    return Effect.gen(function* () {
      const client = yield* clientWithCollections;
      yield* client.FavoriteSnapshot({
        snapshot: ADA,
      });
      yield* client.AddToSnapshotCollection({
        collectionId: SUMMER_ID,
        snapshot: ADA,
      });

      yield* client.DeleteSnapshotCollection({
        id: SUMMER_ID,
      });

      const { collections } = yield* client.ListSnapshotCollections();

      const { memberships } = yield* client.ListSnapshotMemberships({
        snapshotId: ADA.id,
      });

      const { favorites } = yield* client.ListSnapshotFavorites();

      assert.deepStrictEqual(
        Array.map(collections, (collection) => {
          return collection.id;
        }),
        [WINTER_ID],
      );
      assert.deepStrictEqual(memberships, []);
      assert.lengthOf(favorites, 1);
    });
  });
});
