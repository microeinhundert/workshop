import { Story } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { DELETE_SUMMER } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * The person's request to delete Summer streets.
 */
const REQUEST = SnapshotsPageMessage.RequestedCollectionChoice({
  change: DELETE_SUMMER.change,
});

/**
 * The list of the person's collections, which a deletion leaves where it is.
 */
const COLLECTIONS_PAGE = StudioRoute.SnapshotCollections({
  params: {},
  search: {},
});

/**
 * The collections page, its queries still loading.
 */
const summerStory = Effect.map(
  Story.make(SnapshotsPageNoDeps, {
    route: COLLECTIONS_PAGE,
  }),
  (story) => {
    return story.keepPending('collections').keepPending('favorites').keepPending('preferences').keepPending('rejections');
  },
);

describe('Snapshots page collection deletion story', () => {
  it.effect('deletes a collection once while its deletion is in flight', () => {
    return Effect.gen(function* () {
      const story = yield* summerStory;

      story.send(REQUEST).send(REQUEST).send(REQUEST).resolve(saving(DELETE_SUMMER), saved(DELETE_SUMMER)).expectNone();
    });
  });

  it.effect('deletes the collection again once its deletion has ended', () => {
    return Effect.gen(function* () {
      const story = yield* summerStory;

      story.send(REQUEST).resolve(saving(DELETE_SUMMER), saved(DELETE_SUMMER)).send(REQUEST).resolve(saving(DELETE_SUMMER), saved(DELETE_SUMMER));
    });
  });
});
