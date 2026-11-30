import { Router } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { DEFAULT_SNAPSHOT_PREFERENCES } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { ADA, BEN, saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { ADA_OUT_OF_SUMMER, SUMMER, SUMMER_ID, SUMMER_MEMBERS, summerAt } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * Summer streets once Ada's snapshot was taken out of it, which leaves Ben's.
 */
const WITHOUT_ADA = {
  collection: SUMMER,
  members: SUMMER_MEMBERS.members.slice(0, 1),
};

/**
 * The page of Summer streets with its lightbox open at Ada's snapshot, and Ada's snapshot taken out of the collection:
 * the lightbox keeps it.
 */
const afterRemovingAda = Effect.map(
  Story.make(SnapshotsPageNoDeps, {
    route: summerAt(ADA.id),
  }),
  (story) => {
    return story
      .loaded('preferences', DEFAULT_SNAPSHOT_PREFERENCES)
      .loaded('favorites', {
        favorites: [],
      })
      .loaded('rejections', {
        ids: [],
      })
      .loaded('collections', {
        collections: [SUMMER],
      })
      .loaded('collectionMembers', SUMMER_MEMBERS)
      .loaded('memberships', {
        memberships: [
          {
            collectionId: SUMMER_ID,
            snapshotId: ADA.id,
          },
        ],
      })
      .send(
        SnapshotsPageMessage.RequestedCollectionChoice({
          change: ADA_OUT_OF_SUMMER.change,
        }),
      )
      .resolve(saving(ADA_OUT_OF_SUMMER), saved(ADA_OUT_OF_SUMMER))
      .loaded('collectionMembers', WITHOUT_ADA);
  },
);

describe('Snapshots page lightbox card as it is kept', () => {
  it.effect('keeps the record of the snapshot a save took out of the collection', () => {
    return Effect.gen(function* () {
      const story = yield* afterRemovingAda;

      assert.deepStrictEqual(
        Option.map(story.model.card, (card) => {
          return card.id;
        }),
        Option.some(ADA.id),
      );
    });
  });

  it.effect('forgets it once the lightbox has closed', () => {
    return Effect.gen(function* () {
      const story = yield* afterRemovingAda;

      story.send(SnapshotsPageMessage.ClosedSnapshot());

      assert.isTrue(Option.isNone(story.model.card));
    });
  });

  it.effect('forgets it once the lightbox moves to another snapshot', () => {
    return Effect.gen(function* () {
      const story = yield* afterRemovingAda;

      story
        .send(
          SnapshotsPageMessage.RequestedMoveSnapshot({
            direction: 'previous',
          }),
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              snapshot: BEN.id,
            },
            route: summerAt(ADA.id),
            scroll: false,
          }),
          'navigated',
        );

      assert.isTrue(Option.isNone(story.model.card));
    });
  });
});
