import { Component, Query } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotRetryTargetSchema } from '#src/features/snapshots/client/snapshot-retry.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES } from '#src/features/snapshots/model/snapshot-choices.ts';
import { RetrySnapshotList } from '#src/pages/snapshots/snapshots-page/snapshots-page-commands.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure of the search.
 */
const FAILURE = OperationError.make({
  message: 'Studio could not search the snapshots',
});

/**
 * The page's address with a size filter, which names the filters the search runs with.
 */
const SIZED = {
  route: StudioRoute.Snapshots({
    search: {
      minMegapixels: 6,
    },
  }),
};

/**
 * The page's address without a filter, whose search waits for the saved defaults.
 */
const UNFILTERED = {
  route: StudioRoute.Snapshots({
    search: {},
  }),
};

/**
 * The filters the search of {@link SIZED} runs with.
 */
const SIZED_FILTERS = {
  ...DEFAULT_SNAPSHOT_QUERY,
  minMegapixels: 6,
};

/**
 * The page at the given props with the lists it shows beside the search loaded, the saved defaults only when asked.
 */
const pageAt = (props: typeof SIZED, withDefaults: boolean) => {
  return Effect.map(Story.make(SnapshotsPageNoDeps, props), (story) => {
    const listed = story
      .loaded('favorites', {
        favorites: [],
      })
      .loaded('rejections', {
        ids: [],
      })
      .loaded('collections', {
        collections: [],
      });

    if (!withDefaults) {
      return listed.keepPending('preferences');
    }

    return listed.loaded('preferences', DEFAULT_SNAPSHOT_PREFERENCES);
  });
};

describe('Snapshots page retry story', () => {
  it.effect('issues nothing on "Try again" while the filters of the search are unknown', () => {
    return Effect.gen(function* () {
      const story = yield* pageAt(UNFILTERED, false);

      story.send(SnapshotsPageMessage.RequestedRetrySnapshots());

      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('issues nothing on "Try again" while the failed search loads again', () => {
    return Effect.gen(function* () {
      const story = yield* pageAt(SIZED, true);

      story
        .loadFailed('snapshots', FAILURE, {
          waiting: true,
        })
        .send(SnapshotsPageMessage.RequestedRetrySnapshots());

      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('loads again the entry of the search under the filters it runs with once the failed search settled', () => {
    return Effect.gen(function* () {
      const story = yield* pageAt(SIZED, true);

      const retry = RetrySnapshotList.make({
        target: SnapshotRetryTargetSchema.cases.Search.make({
          filters: SIZED_FILTERS,
        }),
      });

      story.loadFailed('snapshots', FAILURE).send(SnapshotsPageMessage.RequestedRetrySnapshots()).expectExact(retry).resolve(RetrySnapshotList, Component.noop);

      assert.deepStrictEqual([Query.invalidatesEntry(retry, SearchSnapshots, SIZED_FILTERS), Query.invalidatesEntry(retry, SearchSnapshots, DEFAULT_SNAPSHOT_QUERY)], [true, false]);
    });
  });
});
