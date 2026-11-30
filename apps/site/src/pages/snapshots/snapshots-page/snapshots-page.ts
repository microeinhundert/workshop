import { Command, Component, Head } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Clipboard } from '@studio/ui/shared/ui/clipboard/clipboard.ts';
import { Duration, Effect, Function, Option, Struct } from 'effect';

import { SaveSnapshotDefaults, SetSnapshotFavorite, SetSnapshotRejection } from '#src/features/snapshots/client/snapshot-choice-commands.ts';
import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { toggledFavorite } from '#src/features/snapshots/model/snapshot-favorite-choice.ts';
import { withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { leavingTo } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { isSameQuery } from '#src/features/snapshots/model/snapshot-searched-query.ts';
import { hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageBody } from '#src/pages/snapshots/snapshots-page/snapshots-page-body.ts';
import { SnapshotsPageHeading } from '#src/pages/snapshots/snapshots-page/snapshots-page-heading.ts';
import { SnapshotsPageLightbox } from '#src/pages/snapshots/snapshots-page/snapshots-page-lightbox.ts';
import { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNotice } from '#src/pages/snapshots/snapshots-page/snapshots-page-notice.ts';
import { addressQuery, copyToast, favoritesOf, isFavoritesRoute, isSavedAsDefaults, lightboxProps, pageTitle, placeOf, rejectedToast, searchedQueryOf, shownQuery, shownSnapshots } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { adoptedSnapshots, filteredSnapshots, namedSnapshot } from '#src/shared/model/routes/studio-route.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * How long the filters must hold still before the page searches, so search words or a camera model typed key by key search once.
 */
const SEARCH_PAUSE = Duration.millis(300);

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
 * The Snapshot Finder's page without its query layer, on the search (`/snapshots`) and on the person's favorites
 * (`/snapshots/favorites`): recent photographs from the place its filters name (Germany until a country or a place is
 * chosen), taken in the last five years, from Wikimedia Commons and Openverse, in a gallery that loads its next page as
 * the page scrolls to its end, narrowed by filters that live in the address; while the address names no filter, the
 * filters the person saved as their defaults apply, and the first filter they change writes them all to the address.
 * A changed filter writes the address, and the new filters start a list of their own: the old filters' fetch is
 * interrupted and their results are dropped. Pressing a snapshot opens its lightbox over the gallery, which stays where
 * it is: which snapshot is open is the address's `?snapshot=`, never the Model's. F favorites a snapshot (or takes its
 * favorite back) and R rejects it, from a focused tile or the lightbox; a rejected snapshot leaves the view at once and
 * its toast offers to undo it.
 */
export const SnapshotsPageNoDeps = Html.component({
  message: SnapshotsPageMessage,
  model: SnapshotsPageModel,
  name: 'SnapshotsPage',
  props: SnapshotsPageProps,
  queries: {
    favorites: {
      args: Function.constant({}),
      query: ListSnapshotFavorites,
    },
    preferences: {
      args: Function.constant({}),
      query: ReadSnapshotPreferences,
    },
    rejections: {
      args: Function.constant({}),
      query: ListSnapshotRejections,
    },
    snapshots: {
      args: ({ model, props, queries }) => {
        return Option.getOrUndefined(searchedQueryOf(props, model, queries));
      },
      debounce: SEARCH_PAUSE,
      dropPrevious: true,
      query: SearchSnapshots,
    },
  },
}).make({
  head: ($) => {
    return [Head.title(pageTitle($.props.route))];
  },
  init: Function.constant({
    isTouched: false,
    shown: Option.none(),
  }),
  update: {
    ChangedSnapshotFilter: ($, { name, value }) => {
      const { route } = $.props;

      if (isFavoritesRoute(route)) {
        return $.model;
      }

      const shown = shownQuery($.props, $.model, $.queries);
      const changed = withChoice(shown, name, value);

      if (!isSameQuery(shown, addressQuery($.props))) {
        return $.evolve({
          isTouched: true,
        }).run(adoptedSnapshots(route, changed));
      }

      return $.evolve({
        isTouched: true,
      }).run(filteredSnapshots(route, name, changed));
    },
    ClickedSaveDefaults: ($) => {
      return $.run(SaveSnapshotDefaults.make(Struct.omit(shownQuery($.props, $.model, $.queries), ['text'])));
    },
    ClosedSnapshot: ($) => {
      return $.evolve({
        shown: Option.none(),
      });
    },
    FailedCopySnapshotId: ($) => {
      return $.send(ToastProvider, copyToast(false));
    },
    OpenedSnapshot: ($, { id }) => {
      return $.evolve({
        shown: Option.some(id),
      }).run(namedSnapshot($.props.route, id));
    },
    RequestedCloseSnapshot: ($) => {
      const { id } = placeOf($.props, $.model, $.queries);

      return $.evolve({
        shown: id,
      }).run(namedSnapshot($.props.route, undefined));
    },
    RequestedCopyIdSnapshotLightbox: ($) => {
      return Option.match(placeOf($.props, $.model, $.queries).id, {
        onNone: Function.constant($.model),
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
      return Option.match(placeOf($.props, $.model, $.queries).next, {
        onNone: Function.constant($.model),
        onSome: ({ id }) => {
          return $.evolve({
            shown: Option.some(id),
          }).run(namedSnapshot($.props.route, id));
        },
      });
    },
    RequestedPreviousSnapshot: ($) => {
      return Option.match(placeOf($.props, $.model, $.queries).previous, {
        onNone: Function.constant($.model),
        onSome: ({ id }) => {
          return $.evolve({
            shown: Option.some(id),
          }).run(namedSnapshot($.props.route, id));
        },
      });
    },
    RequestedRejectSnapshot: ($, { id }) => {
      const moved = leavingTo(placeOf($.props, $.model, $.queries), id);

      const rejecting = $.evolve({
        shown: (shown) => {
          return Option.match(moved, {
            onNone: Function.constant(shown),
            onSome: Function.identity,
          });
        },
      })
        .run(
          SetSnapshotRejection.make({
            id,
            isRejected: true,
          }),
        )
        .send(ToastProvider, rejectedToast(id));

      return Option.match(moved, {
        onNone: Function.constant(rejecting),
        onSome: (target) => {
          return rejecting.run(namedSnapshot($.props.route, Option.getOrUndefined(target)));
        },
      });
    },
    RequestedToggleFavoriteSnapshot: ($, { id }) => {
      return Option.match(
        toggledFavorite(id, {
          favorites: favoritesOf($.queries.favorites),
          snapshots: shownSnapshots(isFavoritesRoute($.props.route), $.queries),
        }),
        {
          onNone: Function.constant($.model),
          onSome: (choice) => {
            return $.run(SetSnapshotFavorite.make(choice));
          },
        },
      );
    },
    SucceededCopySnapshotId: ($) => {
      return $.send(ToastProvider, copyToast(true));
    },
  },
  view: (h, model) => {
    const query = shownQuery(h.props, model, h.queries);

    return PageShell(h, {
      content: [
        ...SnapshotsPageNotice(h, {
          props: h.props.route.search.snapshot,
        }),
        SnapshotsPageBody(h, {
          props: {
            isSavedAsDefaults: isSavedAsDefaults(query, h.queries),
            query,
            results: h.queries,
            route: h.props.route,
          },
        }),
        SnapshotsPageLightbox(h, {
          props: lightboxProps(h.props, model, h.queries),
        }),
      ],
      heading: SnapshotsPageHeading(h, {
        props: {
          query,
          route: h.props.route,
        },
      }),
    });
  },
});

/**
 * The Snapshot Finder's page, answering its queries and commands through the Studio RPC client the entry provides: over HTTP in the
 * browser and in process on the server.
 */
export const SnapshotsPage = SnapshotsPageNoDeps.pipe(
  Component.provide([SearchSnapshots.layer, CopySnapshotId.layer, ListSnapshotFavorites.layer, ListSnapshotRejections.layer, ReadSnapshotPreferences.layer, SetSnapshotFavorite.layer, SetSnapshotRejection.layer, SaveSnapshotDefaults.layer]),
);
