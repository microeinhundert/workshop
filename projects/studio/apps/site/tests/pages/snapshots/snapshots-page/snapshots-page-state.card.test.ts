import { assert, describe, it } from '@effect/vitest';
import { HashSet, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { favoriteChoiceOf, placeOf, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { SUMMER, summerAt } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * The results of a collection page whose only snapshot is Ben's: Ada's was taken out of the collection.
 */
const AFTER_REMOVAL: SnapshotsPageResults = {
  collectionMembers: AsyncResult.success({
    collection: SUMMER,
    members: [
      {
        addedAt: SUMMER.createdAt,
        snapshot: BEN,
      },
    ],
  }),
  collections: AsyncResult.initial(),
  favorites: AsyncResult.success({
    favorites: [],
  }),
  memberships: AsyncResult.initial(),
  preferences: AsyncResult.initial(),
  rejections: AsyncResult.initial(),
  snapshots: AsyncResult.initial(),
};

/**
 * The Model of the page whose lightbox kept Ada's snapshot when it was taken out of the collection.
 */
const KEEPING_ADA = {
  assessments: {},
  card: Option.some(ADA),
  deleting: HashSet.empty(),
  isTouched: false,
  lastCreatedId: Option.none(),
  loadingAfter: Option.none(),
  path: '/snapshots/collections/summer',
  shown: Option.some(ADA.id),
};

describe('Snapshots page lightbox card', () => {
  it('keeps the snapshot shown after a save took it off the list, with its record', () => {
    const place = placeOf(
      {
        route: summerAt(ADA.id),
      },
      KEEPING_ADA,
      AFTER_REMOVAL,
    );

    assert.deepStrictEqual([Option.getOrUndefined(place.id), Option.getOrUndefined(place.shown)?.title, place.isOpen], [ADA.id, ADA.title, true]);
  });

  it('lets the person save the snapshot shown again with the record it kept', () => {
    const choice = favoriteChoiceOf(ADA.id, {
      model: KEEPING_ADA,
      props: {
        route: summerAt(ADA.id),
      },
      queries: AFTER_REMOVAL,
    });

    assert.deepStrictEqual(
      Option.map(choice, (favorite) => {
        return favorite.snapshot?.id;
      }),
      Option.some(ADA.id),
    );
  });

  it('drops the snapshot it kept once another snapshot is shown, so it is no neighbour of the last one', () => {
    const place = placeOf(
      {
        route: summerAt(BEN.id),
      },
      {
        ...KEEPING_ADA,
        shown: Option.some(BEN.id),
      },
      AFTER_REMOVAL,
    );

    assert.deepStrictEqual([Option.isNone(place.next), Option.isNone(place.previous)], [true, true]);
  });

  it('does not find the snapshot it kept for a favorite once the lightbox is closed', () => {
    const closed = {
      ...KEEPING_ADA,
      shown: Option.none(),
    };

    const choice = favoriteChoiceOf(ADA.id, {
      model: closed,
      props: {
        route: summerAt(BEN.id),
      },
      queries: AFTER_REMOVAL,
    });

    assert.isTrue(Option.isNone(choice));
  });
});
