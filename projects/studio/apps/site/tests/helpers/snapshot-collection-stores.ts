import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Array, DateTime, Effect } from 'effect';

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
export const FIRST = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * When the tests save second.
 */
export const SECOND = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * The first snapshot of the examples.
 */
export const ADA = commonsSnapshotTakenOn(1, '2026-05-01');

/**
 * The second snapshot of the examples.
 */
export const BEN = commonsSnapshotTakenOn(2, '2026-05-02');

/**
 * The id of a collection that was never made.
 */
export const MISSING = SnapshotCollectionIdSchema.make('missing');

/**
 * What adding a snapshot to a collection takes.
 */
export const addition = (collectionId: SnapshotCollectionId, snapshot: Snapshot) => {
  return {
    collectionId,
    snapshot,
  };
};

/**
 * That a snapshot is in a collection.
 */
export const membership = (collectionId: SnapshotCollectionId, snapshotId: Snapshot['id']) => {
  return {
    collectionId,
    snapshotId,
  };
};

/**
 * The ids of the snapshots in a listing of members.
 */
export const idsOf = (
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
export const creatorsOf = (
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
export const titlesOf = (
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
export const addedTimesOf = (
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
export const stores = Effect.map(migratedDatabase, (database) => {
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
export const withTwoCollections = Effect.gen(function* () {
  const all = yield* stores;
  yield* all.owner.create(SUMMER_ID, 'Summer streets', FIRST);
  yield* all.owner.create(WINTER_ID, 'Winter lights', SECOND);

  return all;
});
