import { DateTime } from 'effect';

import { SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import type { SnapshotCollection } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';

/**
 * The path of the page of Summer streets, which keys the lightbox on it.
 */
export const SUMMER_PATH = '/snapshots/collections/summer';

/**
 * The page of Summer streets, with its lightbox closed.
 */
export const SUMMER_PAGE = StudioRoute.SnapshotCollection({
  params: {
    collectionId: SnapshotCollectionIdSchema.make('summer'),
  },
});

/**
 * The page of Summer streets with its lightbox open at the snapshot of an id.
 */
export const summerAt = (snapshot: typeof ADA.id) => {
  return StudioRoute.SnapshotCollection({
    params: {
      collectionId: SnapshotCollectionIdSchema.make('summer'),
    },
    search: {
      snapshot,
    },
  });
};

/**
 * Summer streets as its query lists it: Ben's snapshot, added last, before Ada's.
 */
export const SUMMER_MEMBERS = {
  collection: {
    createdAt: DateTime.makeUnsafe(0),
    id: SnapshotCollectionIdSchema.make('summer'),
    name: 'Summer streets',
    size: 2,
  },
  members: [
    {
      addedAt: DateTime.makeUnsafe(2),
      snapshot: BEN,
    },
    {
      addedAt: DateTime.makeUnsafe(1),
      snapshot: ADA,
    },
  ],
};

/**
 * The id of the collection of the examples, "Summer streets".
 */
export const SUMMER_ID = SnapshotCollectionIdSchema.make('summer');

/**
 * The id minted for the collection "Autumn", which is being made.
 */
export const AUTUMN_ID = SnapshotCollectionIdSchema.make('autumn');

/**
 * The id of a second collection of the examples, "Winter lights".
 */
export const WINTER_ID = SnapshotCollectionIdSchema.make('winter');

/**
 * The collection "Summer streets", made first and holding two snapshots.
 */
export const SUMMER: SnapshotCollection = {
  createdAt: DateTime.makeUnsafe(0),
  id: SUMMER_ID,
  name: 'Summer streets',
  size: 2,
};

/**
 * The collection "Winter lights", made after Summer streets and empty.
 */
export const WINTER: SnapshotCollection = {
  createdAt: DateTime.makeUnsafe(1),
  id: WINTER_ID,
  name: 'Winter lights',
  size: 0,
};

/**
 * A change of the collections as the choice that saves it.
 */
const collectionChoice = (change: typeof SnapshotCollectionChoiceSchema.Type) => {
  return SnapshotChoiceSchema.cases.Collection.make({
    change,
  });
};

/**
 * The choice to put Ada's snapshot in Summer streets.
 */
export const ADA_IN_SUMMER = collectionChoice(
  SnapshotCollectionChoiceSchema.cases.Add.make({
    collectionId: SUMMER_ID,
    snapshot: ADA,
  }),
);

/**
 * The choice to take Ada's snapshot out of Summer streets.
 */
export const ADA_OUT_OF_SUMMER = collectionChoice(
  SnapshotCollectionChoiceSchema.cases.Remove.make({
    collectionId: SUMMER_ID,
    snapshotId: ADA.id,
  }),
);

/**
 * The choice to put Ben's snapshot in Winter lights.
 */
export const BEN_IN_WINTER = collectionChoice(
  SnapshotCollectionChoiceSchema.cases.Add.make({
    collectionId: WINTER_ID,
    snapshot: BEN,
  }),
);

/**
 * The choice to make a collection under a name.
 */
export const MAKE_AUTUMN = collectionChoice(
  SnapshotCollectionChoiceSchema.cases.Create.make({
    id: AUTUMN_ID,
    name: 'Autumn',
  }),
);

/**
 * The choice to rename Summer streets.
 */
export const RENAME_SUMMER = collectionChoice(
  SnapshotCollectionChoiceSchema.cases.Rename.make({
    id: SUMMER_ID,
    name: 'Long days',
  }),
);

/**
 * The choice to delete Summer streets.
 */
export const DELETE_SUMMER = collectionChoice(
  SnapshotCollectionChoiceSchema.cases.Delete.make({
    id: SUMMER_ID,
  }),
);

/**
 * The failure the failing collection client ends every call with.
 */
export const COLLECTIONS_GONE = NotFoundError.make({
  message: 'Studio is gone',
});
