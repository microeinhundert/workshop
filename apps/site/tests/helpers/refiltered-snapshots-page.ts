import { Component, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { StudioToasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Duration, Effect, Function, Predicate, Schema } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { CopySnapshotId, SaveSnapshotChoice, SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * How long the search without a size filter takes to answer.
 */
export const SLOW_SEARCH = Duration.seconds(10);

/**
 * How long the search with a size filter takes to answer.
 */
export const QUICK_SEARCH = Duration.seconds(1);

/**
 * The page the search without a size filter answers with.
 */
const SLOW_PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02')],
};

/**
 * The page the search with a size filter answers with.
 */
const QUICK_PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(2, '2024-06-03')],
};

/**
 * The snapshots page whose search answers after {@link SLOW_SEARCH} for the unfiltered address and after
 * {@link QUICK_SEARCH} for one that names a size, with a different photograph each.
 */
const SnapshotsPageSearching = SnapshotsPageNoDeps.pipe(
  Component.provide([
    SearchSnapshots.toLayer(
      Effect.succeed((filters) => {
        if (Predicate.isUndefined(filters.minMegapixels)) {
          return Effect.as(Effect.sleep(SLOW_SEARCH), SLOW_PAGE);
        }

        return Effect.as(Effect.sleep(QUICK_SEARCH), QUICK_PAGE);
      }),
    ),
    CopySnapshotId.layer,
    ListSnapshotFavorites.layer,
    ListSnapshotRejections.layer,
    ReadSnapshotPreferences.layer,
    SaveSnapshotChoice.layer,
  ]),
);

/**
 * What the host hears: the person asked for at least 6 megapixels.
 */
const RefilteredMessage = UiSchema.TaggedEnum({
  ChoseSixMegapixels: {},
});

/**
 * The page's address with and without the size filter.
 */
const ROUTES = {
  filtered: StudioRoute.Snapshots({
    search: {
      minMegapixels: 6,
    },
  }),
  unfiltered: StudioRoute.Snapshots({
    search: {
      licenceMode: 'commercial',
    },
  }),
};

/**
 * The snapshots page at an address the host changes, as the router changes it when a person picks a filter: it starts
 * on the unfiltered address and a button moves it to the one that names a size.
 */
export const RefilteredSnapshotsPage = Html.component({
  message: RefilteredMessage,
  model: Schema.Boolean,
  name: 'RefilteredSnapshotsPage',
}).make({
  init: Function.constFalse,
  update: {
    ChoseSixMegapixels: Function.constTrue,
  },
  view: (h, isFiltered) => {
    return StudioToasts(h, {
      view: (stack) => {
        return h.div.children(
          h.button.on('click', RefilteredMessage.ChoseSixMegapixels()).children('At least 6 MP'),
          SnapshotsPageSearching(h, {
            props: {
              route: isFiltered ? ROUTES.filtered : ROUTES.unfiltered,
            },
          }),
          stack,
        );
      },
    });
  },
});
