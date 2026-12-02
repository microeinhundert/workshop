import { Html } from '@effect/ui/html';
import { StudioToasts } from '@microeinhundert/studio-ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Effect, Function, Schema } from 'effect';

import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { searchingSnapshotsPage } from '#tests/helpers/searching-snapshots-page.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The gallery's one page of two snapshots.
 */
const GALLERY_PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02'), commonsSnapshotTakenOn(2, '2024-06-03')],
};

/**
 * The snapshots page with that page as its gallery; its copy command answers through the clipboard the test provides
 * (see `searchingSnapshotsPage`).
 */
const SnapshotsPageCopying = searchingSnapshotsPage(SearchSnapshots.toLayer(Effect.succeed(GALLERY_PAGE).pipe(Function.constant, Effect.succeed)));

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
