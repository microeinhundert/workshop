import { Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { StudioToasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Effect, Function, Schema } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollectionMembers, ListSnapshotCollections, ListSnapshotMemberships } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { CopySnapshotId, SaveSnapshotChoice, SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The gallery's one page of two snapshots.
 */
const GALLERY_PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02'), commonsSnapshotTakenOn(2, '2024-06-03')],
};

/**
 * The snapshots page with that page as its gallery, and its copy command answering through the clipboard the test
 * provides.
 */
const SnapshotsPageCopying = SnapshotsPageNoDeps.pipe(
  Component.provide([
    SearchSnapshots.toLayer(Effect.succeed(GALLERY_PAGE).pipe(Function.constant, Effect.succeed)),
    CopySnapshotId.layer,
    ListSnapshotCollectionMembers.layer,
    ListSnapshotCollections.layer,
    ListSnapshotFavorites.layer,
    ListSnapshotMemberships.layer,
    ListSnapshotRejections.layer,
    ReadSnapshotPreferences.layer,
    SaveSnapshotChoice.layer,
  ]),
);

/**
 * The snapshots page under the stack of toasts the app holds around its pages, so what the page posts is read from the
 * stack.
 */
export const ToastedSnapshotsPage = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: 'ToastedSnapshotsPage',
  props: SnapshotsPageProps,
}).make({
  init: Function.constNull,
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return StudioToasts(h, {
      view: (stack) => {
        return h.div.children(
          SnapshotsPageCopying(h, {
            props: h.props,
          }),
          stack,
        );
      },
    });
  },
});
