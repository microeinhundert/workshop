import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { placeNameOf } from '@studio/image-search/shared/model/search-query.ts';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Duration, Function, Option, Struct } from 'effect';

import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { lightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { galleryItems, hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageContent } from '#src/pages/snapshots/snapshots-page/snapshots-page-content.ts';
import { SnapshotsPageLightbox } from '#src/pages/snapshots/snapshots-page/snapshots-page-lightbox.ts';
import { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { filteredSnapshots, namedSnapshot } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * How long the filters must hold still before the page searches, so search words or a camera model typed key by key search once.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * The filters the page's route names: its search but the snapshot its lightbox shows.
 */
const snapshotQuery = (props: typeof SnapshotsPageProps.Type): SnapshotQuery => {
  return Struct.omit(props.route.search, ['snapshot']);
};

/**
 * The message for a press on the snapshot of an id.
 */
const openedSnapshot = (id: SnapshotId) => {
  return SnapshotsPageMessage.OpenedSnapshot({
    id,
  });
};

/**
 * What the page knows of its lightbox, from its address, its Model and the snapshots its gallery holds.
 */
const placeOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, snapshots: readonly Snapshot[]) => {
  return lightboxPlace({
    address: Option.fromUndefinedOr(props.route.search.snapshot),
    remembered: model.shown,
    snapshots,
  });
};

/**
 * The Snapshot Finder's page without its query layer: recent photographs from the place its filters name (Germany until a country or a place is chosen), taken in the last five years,
 * from Wikimedia Commons and Openverse, in a gallery that loads its next page as the page scrolls to its end, narrowed by filters
 * that live in the address. A changed filter writes the address, and the new filters start a list of their own: the old
 * filters' fetch is interrupted and their results are dropped, so they never fill the gallery of the new ones.
 * Pressing a snapshot opens its lightbox over the gallery, which stays where it is: which snapshot is open is the
 * address's `?snapshot=`, never the Model's, so a link opens it and the filters and the scroll position outlive it.
 */
export const SnapshotsPageNoDeps = Html.component({
  message: SnapshotsPageMessage,
  model: SnapshotsPageModel,
  name: 'SnapshotsPage',
  props: SnapshotsPageProps,
  queries: {
    snapshots: {
      args: ({ props }) => {
        return snapshotQuery(props);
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
  init: Function.constant({
    shown: Option.none(),
  }),
  update: {
    ChangedSnapshotFilter: ($, { name, value }) => {
      const { route } = $.props;

      return $.run(filteredSnapshots(route, name, withChoice(snapshotQuery($.props), name, value)));
    },
    ClosedSnapshot: ($) => {
      return $.evolve({
        shown: Option.none(),
      });
    },
    OpenedSnapshot: ($, { id }) => {
      return $.evolve({
        shown: Option.some(id),
      }).run(namedSnapshot($.props.route, id));
    },
    RequestedCloseSnapshot: ($) => {
      const { id } = placeOf($.props, $.model, galleryItems($.queries.snapshots));

      return $.evolve({
        shown: id,
      }).run(namedSnapshot($.props.route, undefined));
    },
    RequestedMoreSnapshots: ($) => {
      if (!hasMoreToLoad($.queries.snapshots)) {
        return $.model;
      }

      return $.loadMore('snapshots');
    },
    RequestedNextSnapshot: ($) => {
      return Option.match(placeOf($.props, $.model, galleryItems($.queries.snapshots)).next, {
        onNone: () => {
          return $.model;
        },
        onSome: ({ id }) => {
          return $.evolve({
            shown: Option.some(id),
          }).run(namedSnapshot($.props.route, id));
        },
      });
    },
    RequestedPreviousSnapshot: ($) => {
      return Option.match(placeOf($.props, $.model, galleryItems($.queries.snapshots)).previous, {
        onNone: () => {
          return $.model;
        },
        onSome: ({ id }) => {
          return $.evolve({
            shown: Option.some(id),
          }).run(namedSnapshot($.props.route, id));
        },
      });
    },
  },
  view: (h, model) => {
    const query = snapshotQuery(h.props);

    return PageShell(h, {
      content: [
        SnapshotsPageContent(h, {
          onChangeFilter: SnapshotsPageMessage.ChangedSnapshotFilter,
          onOpen: openedSnapshot,
          onRequestMore: SnapshotsPageMessage.RequestedMoreSnapshots(),
          props: {
            query,
            result: h.queries.snapshots,
          },
        }),
        SnapshotsPageLightbox(h, {
          props: {
            ...placeOf(h.props, model, galleryItems(h.queries.snapshots)),
            licenceMode: query.licenceMode,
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
