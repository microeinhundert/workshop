import { Component, Head } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { ToastIdSchema, Toasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Duration, Function, Option, Struct } from 'effect';

import { SaveSnapshotDefaults, SetSnapshotFavorite, SetSnapshotRejection } from '#src/features/snapshots/client/snapshot-choice-commands.ts';
import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { toggledFavorite } from '#src/features/snapshots/model/snapshot-favorite-choice.ts';
import { withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { leavingTo, lightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { isSameQuery, searchedQuery } from '#src/features/snapshots/model/snapshot-searched-query.ts';
import { undoRejectionToastId } from '#src/features/snapshots/model/snapshot-undo-toast.ts';
import { favoriteOf } from '#src/features/snapshots/model/snapshot-visible.ts';
import { hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageBody } from '#src/pages/snapshots/snapshots-page/snapshots-page-body.ts';
import { SnapshotsPageHeading } from '#src/pages/snapshots/snapshots-page/snapshots-page-heading.ts';
import { SnapshotsPageLightbox } from '#src/pages/snapshots/snapshots-page/snapshots-page-lightbox.ts';
import { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { addressQuery, favoritesOf, isSavedAsDefaults, preferencesOf, shownQuery, shownSnapshots, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { adoptedSnapshots, filteredSnapshots, namedSnapshot } from '#src/shared/model/routes/studio-route.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * How long the filters must hold still before the page searches, so search words or a camera model typed key by key search once.
 */
const SEARCH_PAUSE = Duration.millis(300);

/**
 * What the page knows of its lightbox, from its address, its Model and the snapshots it shows.
 */
const placeOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: SnapshotsPageResults) => {
  return lightboxPlace({
    address: Option.fromUndefinedOr(props.route.search.snapshot),
    remembered: model.shown,
    snapshots: shownSnapshots(props.route._tag === 'SnapshotFavorites', results),
  });
};

/**
 * The toast that tells a snapshot was rejected and offers to undo it.
 */
const rejectedToast = (id: SnapshotId) => {
  return Toasts.show({
    id: ToastIdSchema.make(undoRejectionToastId(id)),
    message: 'Snapshot rejected',
    tone: 'undo',
  });
};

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
        if (props.route._tag === 'SnapshotFavorites') {
          return undefined;
        }

        return Option.getOrUndefined(
          searchedQuery({
            address: addressQuery(props),
            isTouched: model.isTouched,
            preferences: preferencesOf(queries.preferences),
          }),
        );
      },
      debounce: SEARCH_PAUSE,
      dropPrevious: true,
      query: SearchSnapshots,
    },
  },
}).make({
  head: ($) => {
    return [Head.title($.props.route._tag === 'SnapshotFavorites' ? 'Favorite snapshots' : 'Snapshots')];
  },
  init: Function.constant({
    isTouched: false,
    shown: Option.none(),
  }),
  update: {
    ChangedSnapshotFilter: ($, { name, value }) => {
      const { route } = $.props;

      if (route._tag === 'SnapshotFavorites') {
        return $.model;
      }

      const shown = shownQuery($.props, $.model, $.queries);
      const changed = withChoice(shown, name, value);

      if (!isSameQuery(shown, addressQuery($.props))) {
        return $.evolve({ isTouched: true }).run(adoptedSnapshots(route, changed));
      }

      return $.evolve({ isTouched: true }).run(filteredSnapshots(route, name, changed));
    },
    ClickedSaveDefaults: ($) => {
      return $.run(SaveSnapshotDefaults.make(Struct.omit(shownQuery($.props, $.model, $.queries), ['text'])));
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
      const { id } = placeOf($.props, $.model, $.queries);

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
      return Option.match(placeOf($.props, $.model, $.queries).next, {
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
      return Option.match(placeOf($.props, $.model, $.queries).previous, {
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
        onNone: () => {
          return rejecting;
        },
        onSome: (target) => {
          return rejecting.run(namedSnapshot($.props.route, Option.getOrUndefined(target)));
        },
      });
    },
    RequestedToggleFavoriteSnapshot: ($, { id }) => {
      return Option.match(
        toggledFavorite(id, {
          favorites: favoritesOf($.queries.favorites),
          snapshots: shownSnapshots($.props.route._tag === 'SnapshotFavorites', $.queries),
        }),
        {
          onNone: () => {
            return $.model;
          },
          onSome: (choice) => {
            return $.run(SetSnapshotFavorite.make(choice));
          },
        },
      );
    },
  },
  view: (h, model) => {
    const query = shownQuery(h.props, model, h.queries);
    const place = placeOf(h.props, model, h.queries);

    return PageShell(h, {
      content: [
        SnapshotsPageBody(h, {
          props: {
            isSavedAsDefaults: isSavedAsDefaults(query, h.queries),
            query,
            results: h.queries,
            route: h.props.route,
          },
        }),
        SnapshotsPageLightbox(h, {
          props: {
            ...place,
            favorite: Option.flatMap(place.id, (id) => {
              return favoriteOf(favoritesOf(h.queries.favorites), id);
            }),
          },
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
export const SnapshotsPage = SnapshotsPageNoDeps.pipe(Component.provide([SearchSnapshots.layer, ListSnapshotFavorites.layer, ListSnapshotRejections.layer, ReadSnapshotPreferences.layer, SetSnapshotFavorite.layer, SetSnapshotRejection.layer, SaveSnapshotDefaults.layer]));
