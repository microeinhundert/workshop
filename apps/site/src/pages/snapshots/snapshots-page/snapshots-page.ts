import { Command, Component, Head } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { placeNameOf } from '@studio/image-search/shared/model/search-query.ts';
import { type SnapshotId, SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Clipboard } from '@studio/ui/shared/ui/clipboard/clipboard.ts';
import { ToastIdSchema, Toasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Duration, Effect, Function, Option, Struct } from 'effect';

import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { namedSnapshotId, snapshotAddress } from '#src/features/snapshots/model/snapshot-address.ts';
import { withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { lightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { galleryItems, type GalleryResult, hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageContent } from '#src/pages/snapshots/snapshots-page/snapshots-page-content.ts';
import { SnapshotsPageLightbox } from '#src/pages/snapshots/snapshots-page/snapshots-page-lightbox.ts';
import { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNotice } from '#src/pages/snapshots/snapshots-page/snapshots-page-notice.ts';
import { filteredSnapshots, namedSnapshot } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * How long the filters must hold still before the page searches, so search words or a camera model typed key by key search once.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * The toast that says whether the last copy of a snapshot ID worked: a new copy replaces it.
 */
const COPY_TOAST = ToastIdSchema.make('snapshot-id-copy');

/**
 * Puts a snapshot's ID, exactly as it is, on the clipboard, and answers with whether it worked. It reaches the
 * clipboard through the `Clipboard` service, which the entry provides, so a test answers it with a layer of its own.
 * A refused write is no page failure: it answers `FailedCopySnapshotId`, and the page tells the person to copy by hand.
 */
export class CopySnapshotId extends Command.Service<CopySnapshotId>()('@studio/site/pages/snapshots/snapshots-page/snapshots-page/CopySnapshotId', {
  args: {
    id: SnapshotIdSchema,
  },
  success: SnapshotsPageMessage,
}) {
  /**
   * The command answered by the Studio's clipboard.
   */
  static readonly layer = this.toLayer(
    Clipboard.use((clipboard) => {
      return Effect.succeed(({ id }) => {
        return clipboard.writeText(id).pipe(
          Effect.as(SnapshotsPageMessage.SucceededCopySnapshotId()),
          Effect.catchTag('ClipboardRefused', () => {
            return Effect.succeed(SnapshotsPageMessage.FailedCopySnapshotId());
          }),
        );
      });
    }),
  );
}

/**
 * The filters the page's route names: its search but the snapshot its lightbox shows.
 */
const snapshotQuery = (props: typeof SnapshotsPageProps.Type): SnapshotQuery => {
  return Struct.omit(props.route.search, ['snapshot']);
};

/**
 * Options of {@link SnapshotsPageHeading}: the filters the page's route names, as its `props`.
 */
interface SnapshotsPageHeadingOptions {
  readonly props: SnapshotQuery;
}

/**
 * The page's heading: its title, and the place the filters name with the time and sources the gallery draws from.
 */
const SnapshotsPageHeading = <Msg>(h: Html.H<Msg>, options: SnapshotsPageHeadingOptions) => {
  return PageHeader(h, {
    facts: [h.span.children(`Recent photographs from ${placeNameOf(options.props)}, taken in the last five years, from Wikimedia Commons and Openverse`)],
    props: {
      title: 'Snapshots',
    },
  });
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
 * The message for a press on the Copy ID button of the snapshot of an id.
 */
const copiedSnapshotId = (id: SnapshotId) => {
  return SnapshotsPageMessage.RequestedCopySnapshotId({
    id,
  });
};

/**
 * What the page knows of its lightbox, from its address, its Model and the snapshots its gallery holds.
 */
const placeOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, snapshots: readonly Snapshot[]) => {
  return lightboxPlace({
    address: namedSnapshotId(snapshotAddress(props.route.search.snapshot)),
    remembered: model.shown,
    snapshots,
  });
};

/**
 * What the page gives its lightbox: where it is, and the licence mode its filters name, which a download's rights are
 * checked against.
 */
const lightboxOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, result: GalleryResult) => {
  return {
    ...placeOf(props, model, galleryItems(result)),
    licenceMode: snapshotQuery(props).licenceMode,
  };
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
    FailedCopySnapshotId: ($) => {
      return $.send(
        ToastProvider,
        Toasts.show({
          id: COPY_TOAST,
          message: 'The ID could not be copied. Select it and copy it by hand.',
          tone: 'failure',
        }),
      );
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
    RequestedCopyIdSnapshotLightbox: ($) => {
      return Option.match(placeOf($.props, $.model, galleryItems($.queries.snapshots)).id, {
        onNone: () => {
          return $.model;
        },
        onSome: (id) => {
          return $.run(
            CopySnapshotId.make({
              id,
            }),
          );
        },
      });
    },
    RequestedCopySnapshotId: ($, { id }) => {
      return $.run(
        CopySnapshotId.make({
          id,
        }),
      );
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
    SucceededCopySnapshotId: ($) => {
      return $.send(
        ToastProvider,
        Toasts.show({
          id: COPY_TOAST,
          message: 'Snapshot ID copied',
          tone: 'success',
        }),
      );
    },
  },
  view: (h, model) => {
    const query = snapshotQuery(h.props);

    return PageShell(h, {
      content: [
        ...SnapshotsPageNotice(h, {
          props: h.props.route.search.snapshot,
        }),
        SnapshotsPageContent(h, {
          onChangeFilter: SnapshotsPageMessage.ChangedSnapshotFilter,
          onCopyId: copiedSnapshotId,
          onOpen: openedSnapshot,
          onRequestMore: SnapshotsPageMessage.RequestedMoreSnapshots(),
          props: {
            query,
            result: h.queries.snapshots,
          },
        }),
        SnapshotsPageLightbox(h, {
          props: lightboxOf(h.props, model, h.queries.snapshots),
        }),
      ],
      heading: [
        SnapshotsPageHeading(h, {
          props: query,
        }),
      ],
    });
  },
});

/**
 * The Snapshot Finder's page, answering its query through the Studio RPC client the entry provides: over HTTP in the
 * browser and in process on the server.
 */
export const SnapshotsPage = SnapshotsPageNoDeps.pipe(Component.provide([SearchSnapshots.layer, CopySnapshotId.layer]));
