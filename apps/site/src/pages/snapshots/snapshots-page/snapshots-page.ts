import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Schema } from 'effect';

import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { hasMoreToLoad, SnapshotGallery } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * The Snapshot Finder's page without its query layer: recent photographs from Germany, taken in the last five years,
 * from Wikimedia Commons, in a gallery that loads its next page as the page scrolls to its end.
 */
export const SnapshotsPageNoDeps = Html.component({
  message: SnapshotsPageMessage,
  model: Schema.Struct({}),
  name: 'SnapshotsPage',
  queries: {
    snapshots: {
      args: Function.constant({}),
      query: SearchSnapshots,
    },
  },
}).make({
  head: () => {
    return [Head.title('Snapshots')];
  },
  init: Function.constant({}),
  update: {
    RequestedMoreSnapshots: ($) => {
      if (!hasMoreToLoad($.queries.snapshots)) {
        return $.model;
      }

      return $.loadMore('snapshots');
    },
  },
  view: (h) => {
    return PageShell(h, {
      content: [
        SnapshotGallery(h, {
          onRequestMore: SnapshotsPageMessage.RequestedMoreSnapshots(),
          props: {
            result: h.queries.snapshots,
          },
        }),
      ],
      heading: [
        PageHeader(h, {
          facts: [h.span.children('Recent photographs from Germany, taken in the last five years, from Wikimedia Commons')],
          props: {
            title: 'Snapshots',
          },
        }),
      ],
    });
  },
});

/**
 * The Snapshot Finder's page, answering its query through the Studio RPC client the entry provides: over HTTP in the
 * browser and in process on the server.
 */
export const SnapshotsPage = SnapshotsPageNoDeps.pipe(Component.provide(SearchSnapshots.layer));
