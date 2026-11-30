import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { placeNameOf } from '@studio/image-search/shared/model/search-query.ts';
import { Duration, Function, Schema } from 'effect';

import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageContent } from '#src/pages/snapshots/snapshots-page/snapshots-page-content.ts';
import { SnapshotsPageMessage, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { filteredSnapshots } from '#src/shared/model/routes/studio-route.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * How long the filters must hold still before the page searches, so search words or a camera model typed key by key search once.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * The Snapshot Finder's page without its query layer: recent photographs from the place its filters name (Germany until a country or a place is chosen), taken in the last five years,
 * from Wikimedia Commons and Openverse, in a gallery that loads its next page as the page scrolls to its end, narrowed by filters
 * that live in the address. A changed filter writes the address, and the new filters start a list of their own: the old
 * filters' fetch is interrupted and their results are dropped, so they never fill the gallery of the new ones.
 */
export const SnapshotsPageNoDeps = Html.component({
  message: SnapshotsPageMessage,
  model: Schema.Struct({}),
  name: 'SnapshotsPage',
  props: SnapshotsPageProps,
  queries: {
    snapshots: {
      args: ({ props }) => {
        return props.route.search;
      },
      debounce: SEARCH_PAUSE,
      dropPrevious: true,
      query: SearchSnapshots,
    },
  },
}).make({
  head: () => {
    return [Head.title('Snapshots')];
  },
  init: Function.constant({}),
  update: {
    ChangedSnapshotFilter: ($, { name, value }) => {
      const { route } = $.props;

      return $.run(filteredSnapshots(route, name, withChoice(route.search, name, value)));
    },
    RequestedMoreSnapshots: ($) => {
      if (!hasMoreToLoad($.queries.snapshots)) {
        return $.model;
      }

      return $.loadMore('snapshots');
    },
  },
  view: (h) => {
    const query = h.props.route.search;

    return PageShell(h, {
      content: [
        SnapshotsPageContent(h, {
          onChangeFilter: SnapshotsPageMessage.ChangedSnapshotFilter,
          onRequestMore: SnapshotsPageMessage.RequestedMoreSnapshots(),
          props: {
            query,
            result: h.queries.snapshots,
          },
        }),
      ],
      heading: [
        PageHeader(h, {
          facts: [h.span.children(`Recent photographs from ${placeNameOf(query)}, taken in the last five years, from Wikimedia Commons and Openverse`)],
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
