import { Query } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { ListSnapshotCollectionMembers, ListSnapshotCollections, ListSnapshotMemberships } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { collectionPatchesOf, SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { AUTUMN_ID, SUMMER, SUMMER_ID, WINTER, WINTER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

describe('Snapshot collection saves as they run', () => {
  it('show a snapshot in a collection from the moment it is added, once, at the front', () => {
    const shown = Query.applyPatches(
      collectionPatchesOf(
        SnapshotCollectionChoiceSchema.cases.Add.make({
          collectionId: SUMMER_ID,
          snapshot: ADA,
        }),
      ),
      ListSnapshotMemberships,
      {
        snapshotId: ADA.id,
      },
      {
        memberships: [
          {
            collectionId: SUMMER_ID,
            snapshotId: BEN.id,
          },
          {
            collectionId: SUMMER_ID,
            snapshotId: ADA.id,
          },
        ],
      },
    );

    assert.deepStrictEqual(shown.memberships, [
      {
        collectionId: SUMMER_ID,
        snapshotId: ADA.id,
      },
      {
        collectionId: SUMMER_ID,
        snapshotId: BEN.id,
      },
    ]);
  });

  it('take a snapshot out of its collection, and out of that collection’s page, leaving its other collections', () => {
    const remove = collectionPatchesOf(
      SnapshotCollectionChoiceSchema.cases.Remove.make({
        collectionId: SUMMER_ID,
        snapshotId: ADA.id,
      }),
    );

    const memberships = Query.applyPatches(
      remove,
      ListSnapshotMemberships,
      {
        snapshotId: ADA.id,
      },
      {
        memberships: [
          {
            collectionId: SUMMER_ID,
            snapshotId: ADA.id,
          },
          {
            collectionId: WINTER_ID,
            snapshotId: ADA.id,
          },
        ],
      },
    );

    const page = Query.applyPatches(
      remove,
      ListSnapshotCollectionMembers,
      {
        id: SUMMER_ID,
      },
      {
        collection: SUMMER,
        members: [
          {
            addedAt: SUMMER.createdAt,
            snapshot: ADA,
          },
          {
            addedAt: SUMMER.createdAt,
            snapshot: BEN,
          },
        ],
      },
    );

    assert.deepStrictEqual(memberships.memberships, [
      {
        collectionId: WINTER_ID,
        snapshotId: ADA.id,
      },
    ]);
    assert.deepStrictEqual(
      [
        page.collection.size,
        Array.map(page.members, (member) => {
          return member.snapshot.id;
        }),
      ],
      [1, [BEN.id]],
    );
  });

  it('take a deleted collection out of the collections', () => {
    const shown = Query.applyPatches(
      collectionPatchesOf(
        SnapshotCollectionChoiceSchema.cases.Delete.make({
          id: SUMMER_ID,
        }),
      ),
      ListSnapshotCollections,
      {},
      {
        collections: [WINTER, SUMMER],
      },
    );

    assert.deepStrictEqual(shown.collections, [WINTER]);
  });

  it('leave a new or a renamed collection to the refetch', () => {
    const made = collectionPatchesOf(
      SnapshotCollectionChoiceSchema.cases.Create.make({
        id: AUTUMN_ID,
        name: 'Autumn',
      }),
    );

    const renamed = collectionPatchesOf(
      SnapshotCollectionChoiceSchema.cases.Rename.make({
        id: SUMMER_ID,
        name: 'Long days',
      }),
    );

    assert.deepStrictEqual([made, renamed], [[], []]);
  });
});
