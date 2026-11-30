import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Array, DateTime, Effect, Option, Struct } from 'effect';

import { SqlSnapshotChoices } from '#src/features/snapshots/api/sql-snapshot-choices.ts';
import { SqlSnapshotCollections } from '#src/features/snapshots/api/sql-snapshot-collections.ts';
import { type SnapshotCollectionId, SnapshotCollectionIdSchema, UserIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { SUMMER_ID, WINTER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the tests save first.
 */
const FIRST = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * When the tests save second.
 */
const SECOND = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * The first snapshot of the examples.
 */
const ADA = commonsSnapshotTakenOn(1, '2026-05-01');

/**
 * The second snapshot of the examples.
 */
const BEN = commonsSnapshotTakenOn(2, '2026-05-02');

/**
 * The id of a collection that was never made.
 */
const MISSING = SnapshotCollectionIdSchema.make('missing');

/**
 * What adding a snapshot to a collection takes.
 */
const addition = (collectionId: SnapshotCollectionId, snapshot: Snapshot) => {
  return {
    collectionId,
    snapshot,
  };
};

/**
 * That a snapshot is in a collection.
 */
const membership = (collectionId: SnapshotCollectionId, snapshotId: Snapshot['id']) => {
  return {
    collectionId,
    snapshotId,
  };
};

/**
 * The ids of the snapshots in a listing of members.
 */
const idsOf = (
  members: readonly {
    readonly snapshot: Snapshot;
  }[],
) => {
  return Array.map(members, (member) => {
    return member.snapshot.id;
  });
};

/**
 * The creators of the snapshots in a listing of members.
 */
const creatorsOf = (
  members: readonly {
    readonly snapshot: Snapshot;
  }[],
) => {
  return Array.map(members, (member) => {
    return member.snapshot.creator;
  });
};

/**
 * The titles of the snapshots in a listing of members.
 */
const titlesOf = (
  members: readonly {
    readonly snapshot: Snapshot;
  }[],
) => {
  return Array.map(members, (member) => {
    return member.snapshot.title;
  });
};

/**
 * The times the members of a listing were added, in milliseconds.
 */
const addedTimesOf = (
  members: readonly {
    readonly addedAt: DateTime.Utc;
  }[],
) => {
  return Array.map(members, (member) => {
    return DateTime.toEpochMillis(member.addedAt);
  });
};

/**
 * The owner's collections and favorites, and another user's collections, on the same fresh migrated database.
 */
const stores = Effect.map(migratedDatabase, (database) => {
  const other = userRecords(database, UserIdSchema.make('bob'));
  const owner = userRecords(database, OWNER);

  return {
    favorites: new SqlSnapshotChoices(owner),
    other: new SqlSnapshotCollections(other),
    owner: new SqlSnapshotCollections(owner),
  };
});

/**
 * The owner's collections Summer streets (made first) and Winter lights (made second), both empty.
 */
const withTwoCollections = Effect.gen(function* () {
  const all = yield* stores;
  yield* all.owner.create(SUMMER_ID, 'Summer streets', FIRST);
  yield* all.owner.create(WINTER_ID, 'Winter lights', SECOND);

  return all;
});

describe('SQL snapshot collections', () => {
  describe('Collections', () => {
    it.effect('list newest first with the number of snapshots in each', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(SUMMER_ID, BEN), SECOND);

        const listed = yield* owner.list;

        assert.deepStrictEqual(
          Array.map(listed, (collection) => {
            return [collection.name, collection.size];
          }),
          [
            ['Winter lights', 0],
            ['Summer streets', 2],
          ],
        );
      });
    });

    it.effect('keep the name and the time of their first creation when they are made again under the same id', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.create(SUMMER_ID, 'Another name', SECOND);

        const listed = yield* owner.list;

        const summer = Array.findFirst(listed, (collection) => {
          return collection.id === SUMMER_ID;
        });

        assertSome(
          Option.map(summer, (collection) => {
            return [collection.name, DateTime.toEpochMillis(collection.createdAt)];
          }),
          ['Summer streets', DateTime.toEpochMillis(FIRST)],
        );
      });
    });

    it.effect('are the owner’s alone', () => {
      return Effect.gen(function* () {
        const { other } = yield* withTwoCollections;

        const listed = yield* other.list;

        assert.deepStrictEqual(listed, []);
      });
    });

    it.effect('rename to the name given and answer the collection', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;

        const renamed = yield* owner.rename(SUMMER_ID, 'Long days');

        assertSome(Option.map(renamed, Struct.get('name')), 'Long days');
      });
    });

    it.effect('answer none when a collection that is none, or another user’s, is renamed', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* withTwoCollections;

        const missing = yield* owner.rename(MISSING, 'Nothing');
        const foreign = yield* other.rename(SUMMER_ID, 'Taken');
        const unchanged = yield* owner.list;

        assertNone(missing);
        assertNone(foreign);
        assert.deepStrictEqual(Array.map(unchanged, Struct.get('name')), ['Winter lights', 'Summer streets']);
      });
    });
  });

  describe('Snapshots in a collection', () => {
    it.effect('list newest first with the finder’s record and the time they were added', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(SUMMER_ID, BEN), SECOND);

        const found = yield* owner.members(SUMMER_ID);

        assertSome(
          Option.map(found, ({ collection, members }) => {
            return [collection.size, idsOf(members), creatorsOf(members)];
          }),
          [2, [BEN.id, ADA.id], [BEN.creator, ADA.creator]],
        );
      });
    });

    it.effect('are none for a collection that is none', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;

        const found = yield* owner.members(MISSING);

        assertNone(found);
      });
    });

    it.effect('join a collection once: adding one again changes nothing, not its first record or time', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(
          addition(SUMMER_ID, {
            ...ADA,
            title: 'Retitled',
          }),
          SECOND,
        );

        const found = yield* owner.members(SUMMER_ID);

        assertSome(
          Option.map(found, ({ collection, members }) => {
            return [collection.size, titlesOf(members), addedTimesOf(members)];
          }),
          [1, [ADA.title], [DateTime.toEpochMillis(FIRST)]],
        );
      });
    });

    it.effect('may be in several collections at once', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(WINTER_ID, ADA), SECOND);

        const memberships = yield* owner.memberships;

        assert.sameDeepMembers([...memberships], [membership(SUMMER_ID, ADA.id), membership(WINTER_ID, ADA.id)]);
      });
    });

    it.effect('are not added to a collection that is none, or another user’s', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* withTwoCollections;
        yield* owner.add(addition(MISSING, ADA), FIRST);
        yield* other.add(addition(SUMMER_ID, ADA), FIRST);

        const memberships = yield* owner.memberships;

        assert.deepStrictEqual(memberships, []);
      });
    });

    it.effect('leave the other collections and the favorite untouched when one is removed from a collection', () => {
      return Effect.gen(function* () {
        const { favorites, owner } = yield* withTwoCollections;
        yield* favorites.favorite(ADA, FIRST);
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(WINTER_ID, ADA), FIRST);

        yield* owner.remove(SUMMER_ID, ADA.id);

        const memberships = yield* owner.memberships;
        const saved = yield* favorites.listFavorites;

        assert.deepStrictEqual(memberships, [membership(WINTER_ID, ADA.id)]);
        assert.deepStrictEqual(idsOf(saved), [ADA.id]);
      });
    });
  });

  describe('Deleting a collection', () => {
    it.effect('deletes its snapshots with it in one batch and keeps the other collections and every favorite', () => {
      return Effect.gen(function* () {
        const { favorites, owner } = yield* withTwoCollections;
        yield* favorites.favorite(ADA, FIRST);
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(SUMMER_ID, BEN), FIRST);
        yield* owner.add(addition(WINTER_ID, ADA), FIRST);

        yield* owner.delete(SUMMER_ID);

        const listed = yield* owner.list;
        const memberships = yield* owner.memberships;
        const gone = yield* owner.members(SUMMER_ID);
        const saved = yield* favorites.listFavorites;

        assert.deepStrictEqual(Array.map(listed, Struct.get('id')), [WINTER_ID]);
        assert.deepStrictEqual(memberships, [membership(WINTER_ID, ADA.id)]);
        assertNone(gone);
        assert.lengthOf(saved, 1);
      });
    });

    it.effect('reaches no other user’s collection', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);

        yield* other.delete(SUMMER_ID);

        const listed = yield* owner.list;
        const memberships = yield* owner.memberships;

        assert.lengthOf(listed, 2);
        assert.lengthOf(memberships, 1);
      });
    });
  });
});
