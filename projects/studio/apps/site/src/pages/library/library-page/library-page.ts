import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Effect, Function, Number, Option, Predicate, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { libraryLabel } from '#src/features/generations/model/library-display.ts';
import { pressedSelection, remainingSelection, toggledSelecting } from '#src/features/results/model/image-selection.ts';
import { pageImages } from '#src/features/results/model/library-images.ts';
import { type LibraryListing, listedImages, settledPage, shownListing, startUnder } from '#src/features/results/model/library-listings.ts';
import { closingTile, keyAt, openedViewer, openerOf, openingTile, viewerPlace, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import { imageGridState } from '#src/features/results/ui/image-grid/image-grid-state.ts';
import { LibraryImages, type LibraryImagesProps, libraryImagesProps } from '#src/features/results/ui/library-images/library-images.ts';
import { replacedImage } from '#src/features/results/ui/replaced-image/replaced-image.ts';
import { searchedLibrary } from '#src/pages/library/library-page/library-page-commands.ts';
import { LibraryPageHeader, type LibraryPageHeaderOptions } from '#src/pages/library/library-page/library-page-header.ts';
import { LibraryPageMessage, LibraryPageModel, LibraryPageProps, openedAt, replacedWith, resolvedZone, submittedSearch } from '#src/pages/library/library-page/library-page-messages.ts';
import { LibraryPageSelection } from '#src/pages/library/library-page/library-page-selection.ts';
import { LibraryPageViewer } from '#src/pages/library/library-page/library-page-viewer.ts';
import { viewerZone } from '#src/shared/client/viewer-zone.ts';
import { isSameLibraryQuery, type LibraryQuery, LibraryQuerySchema, libraryStart } from '#src/shared/model/library-query.ts';
import { namedImage } from '#src/shared/model/routes/studio-route.ts';
import { ANSWERS_AFTER, isListingTransition, JOINED_ENTER } from '#src/shared/ui/listing-answers.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * Loads the library's listing again, for the "Try again" of a failed listing: it does nothing itself, and its run marks
 * the entry of the listing the library query shows stale, the favorites or every image, which refetches it.
 */
export class RetryLibrary extends Command.Service<RetryLibrary>()('@microeinhundert/studio-site/pages/library/library-page/library-page/RetryLibrary', {
  args: LibraryQuerySchema,
  invalidates: (query) => {
    return [
      shownListing(query, {
        favorites: ListFavorites.entry(libraryStart(query)),
        images: ListImages.entry(libraryStart(query)),
      }),
    ];
  },
  mode: 'queue',
}) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(Function.constant(Effect.void));
}

/**
 * The library query the page's route names: its search but the image its viewer shows.
 */
const libraryQuery = (props: typeof LibraryPageProps.Type): LibraryQuery => {
  return Struct.omit(props.route.search, ['image']);
};

/**
 * Whether the listing shown is the page held from another library query while that query's page loads, as after
 * "Older": its images are not the page the address names, so a press on one is not taken as opening it.
 */
const isHeldFromOtherQuery = (listing: LibraryListing, props: typeof LibraryPageProps.Type, model: typeof LibraryPageModel.Type) => {
  return listing.waiting && !isSameLibraryQuery(model.heldQuery, libraryQuery(props));
};

/**
 * The options of the page's header: the listing it counts and the query it labels, whether the page selects images, and
 * the messages the search field and the Select button send.
 */
const headerOf = (libraryImages: LibraryImagesProps, query: LibraryQuery, isSelecting: boolean): LibraryPageHeaderOptions<typeof LibraryPageMessage.Type> => {
  return {
    onSearch: submittedSearch,
    onSelect: LibraryPageMessage.ToggledSelecting(),
    props: {
      isSelecting,
      libraryImages,
      query,
    },
  };
};

/**
 * The library page without its query layers: every image, newest first, in an edge-to-edge grid sectioned by day, or
 * only the favorites; its head carries the count and the switch between the two. It reads one page of the listing of
 * its filter at the start its props name and derives the listing's props from the query's result on every render, so
 * its Model holds no copy of fetched data. Pressing an image opens it in the full-screen `ImageViewer` over the page,
 * which follows the image as the listing changes and closes once none of its images is left. Which image is open is
 * the address's `?image=`, never the Model's: the page writes it into its route's search itself
 * (`namedImage`, a `Router.patchSearch`). A history entry saves it as never listed, so after Back the page it restores is simply there
 * again, with the viewer open at the image its address names.
 */
export const LibraryPageNoDeps = Html.component({
  message: LibraryPageMessage,
  model: LibraryPageModel,
  name: 'LibraryPage',
  props: LibraryPageProps,
  queries: {
    favorites: {
      args: ({ props }) => {
        return startUnder('favorites', libraryQuery(props));
      },
      onChange: () => {
        return LibraryPageMessage.ChangedImages();
      },
      query: ListFavorites,
    },
    images: {
      args: ({ props }) => {
        return startUnder(undefined, libraryQuery(props));
      },
      onChange: () => {
        return LibraryPageMessage.ChangedImages();
      },
      query: ListImages,
    },
  },
  restore: (model) => {
    return LibraryPageModel.make({
      ...model,
      listed: 'never',
      opener: Option.none(),
      selection: Option.none(),
    });
  },
}).make({
  head: ($) => {
    return [Head.title(libraryLabel(libraryQuery($.props).filter))];
  },
  init: ($) => {
    return {
      heldQuery: libraryQuery($.props),
      listed: 'never',
      opener: Option.none(),
      opening: 0,
      selection: Option.none(),
      shownAt: Option.none(),
      zone: Option.none(),
    };
  },
  subscriptions: ($) => {
    const replaced = shownListing(libraryQuery($.props), $.queries).pipe(
      settledPage,
      Option.flatMap((page) => {
        return replacedImage(viewerPlace($.props.route.search, $.model), pageImages(page, $.model.zone), replacedWith);
      }),
      Option.toArray,
    );

    return [viewerZone(resolvedZone), ...replaced];
  },
  update: {
    ChangedImages: ($) => {
      const listing = shownListing(libraryQuery($.props), $.queries);

      if (!AsyncResult.isSuccess(listing) || listing.waiting) {
        return $.model;
      }

      const place = viewerPlace($.props.route.search, $.model);
      const images = pageImages(listing.value, $.model.zone);

      const shown = $.evolve({
        heldQuery: libraryQuery($.props),
        listed: ANSWERS_AFTER.get($.model.listed),
        shownAt: Option.orElse(viewerPosition(place, images), () => {
          return $.model.shownAt;
        }),
      });

      const viewer = openedViewer(place, {
        images,
      });

      if (!isListingTransition($.model.listed, viewer.open)) {
        return shown;
      }

      return shown.viewTransition(['library']);
    },
    ClickedRetry: ($) => {
      const query = libraryQuery($.props);

      if (shownListing(query, $.queries).waiting) {
        return $.model;
      }

      return $.run(RetryLibrary.make(query));
    },
    ClosedViewer: ($) => {
      return $.evolve({
        opener: Option.none(),
      });
    },
    DeletedSelected: ($, { failed }) => {
      return $.evolve({
        selection: remainingSelection(failed),
      });
    },
    EndedSelected: ($) => {
      return $.evolve({
        selection: Option.none(),
      });
    },
    OpenedImage: ($, { index }) => {
      const listing = shownListing(libraryQuery($.props), $.queries);

      if (isHeldFromOtherQuery(listing, $.props, $.model)) {
        return $.model;
      }

      if (Option.isSome($.model.selection)) {
        return $.evolve({
          selection: Option.map($.model.selection, (selection) => {
            return pressedSelection(selection, listedImages(listing, $.model.zone), index);
          }),
        });
      }

      return Option.match(keyAt(listedImages(listing, $.model.zone), index), {
        onNone: () => {
          return $.model;
        },
        onSome: (image) => {
          return $.evolve({
            opener: Option.some(openingTile(image)),
            opening: Number.increment,
            shownAt: Option.some(index),
          }).run(namedImage($.props.route, image));
        },
      });
    },
    ReplacedImage: ($, { image }) => {
      return $.evolve({
        opening: Number.increment,
      }).run(namedImage($.props.route, image));
    },
    RequestedCloseViewer: ($) => {
      return $.evolve({
        opener: Option.map(closingTile),
        opening: Number.increment,
      }).run(namedImage($.props.route, undefined));
    },
    ResolvedZone: ($, { zone }) => {
      return $.evolve({
        zone: Option.some(zone),
      });
    },
    ShowedViewer: ($, { index }) => {
      const key = keyAt(listedImages(shownListing(libraryQuery($.props), $.queries), $.model.zone), index);

      if (Predicate.isUndefined($.props.route.search.image) || Option.isNone(key)) {
        return $.model;
      }

      return $.evolve({
        opening: Number.increment,
        shownAt: Option.some(index),
      }).run(namedImage($.props.route, key.value));
    },
    SubmittedSearch: ($, { search }) => {
      return $.run(searchedLibrary($.props.route, search));
    },
    ToggledSelecting: ($) => {
      return $.evolve({
        selection: toggledSelecting($.model.selection),
      });
    },
  },
  view: (h, model) => {
    const query = libraryQuery(h.props);
    const libraryImages = libraryImagesProps(shownListing(query, h.queries), query, model.zone);

    return PageShell(h, {
      content: [
        ...LibraryImages(h, {
          onOpen: openedAt,
          onRetry: LibraryPageMessage.ClickedRetry(),
          props: {
            listing: libraryImages,
            state: imageGridState(JOINED_ENTER.get(model.listed), openerOf(model), model.selection),
          },
        }),
        ...LibraryPageSelection(h, {
          props: {
            libraryImages,
            selection: model.selection,
          },
        }),
        LibraryPageViewer(h, {
          props: {
            libraryImages,
            place: viewerPlace(h.props.route.search, model),
          },
        }),
      ],
      heading: [LibraryPageHeader(h, headerOf(libraryImages, query, Option.isSome(model.selection)))],
    });
  },
});

/**
 * The library page, answering its queries through the Studio RPC client the entry provides: over HTTP in the browser
 * and in process on the server.
 */
export const LibraryPage = LibraryPageNoDeps.pipe(Component.provide([ListFavorites.layer, ListImages.layer, RetryLibrary.layer]));
