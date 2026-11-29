import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import type { Enter } from '@studio/ui/primitives/motion/motion.ts';
import { Function, Match, Option, Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { libraryLabel } from '#src/features/generations/model/library-display.ts';
import { isSameLibraryQuery } from '#src/features/generations/model/library-query.ts';
import { pageImages } from '#src/features/results/model/library-images.ts';
import { type LibraryListing, listedImages, settledPage, shownListing, startUnder } from '#src/features/results/model/library-listings.ts';
import { keyAt, viewerPlace, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import { LibraryPageHeader } from '#src/features/results/pages/library-page/library-page-header.ts';
import { LibraryPageEvents, LibraryPageMessage, LibraryPageModel, LibraryPageProps } from '#src/features/results/pages/library-page/library-page-messages.ts';
import { LibraryPageViewer, openedAt, replacedWith, requestedImage } from '#src/features/results/pages/library-page/library-page-viewer.ts';
import { LibraryImages, libraryImagesProps } from '#src/features/results/ui/library-images/library-images.ts';
import { replacedImage } from '#src/features/results/ui/replaced-image/replaced-image.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * How often the library listing has answered with a page, as {@link LibraryPageModel} counts it.
 */
type LibraryListed = (typeof LibraryPageModel.Type)['listed'];

/**
 * How often the listing has answered with a page once it answered with one more.
 */
const LISTED_AFTER: Readonly<Record<LibraryListed, LibraryListed>> = {
  again: 'again',
  never: 'once',
  once: 'again',
};

/**
 * How an image that joins the listing enters: it rises in only once the listing settled on a page after the first.
 */
const JOINED_IMAGE_ENTER: Readonly<Record<LibraryListed, Enter>> = {
  again: 'rise',
  never: 'none',
  once: 'none',
};

/**
 * Whether the listing shown is the page held from another library query while that query's page loads, as after
 * "Older": its images are not the page the address names, so a press on one is not taken as opening it.
 */
const isHeldFromOtherQuery = (listing: LibraryListing, props: typeof LibraryPageProps.Type, model: typeof LibraryPageModel.Type) => {
  return listing.waiting && !isSameLibraryQuery(model.heldQuery, props.query);
};

/**
 * The library page without its query layers: every image, newest first, in an edge-to-edge grid sectioned by day, or
 * only the favorites; its head carries the count and the switch between the two. It reads one page of the listing of
 * its filter at the start its props name and derives the listing's props from the query's result on every render, so
 * its Model holds no copy of fetched data. Pressing an image opens it in the full-screen `ImageViewer` over the page,
 * which follows the image as the listing changes and closes once none of its images is left. Which image is open is
 * the address's `?image=`, never the Model's: the page asks the page that holds the address to name it
 * (`RequestedImage`). A history entry saves it as never listed, so after Back the page it restores is simply there
 * again, with the viewer open at the image its address names.
 */
export const LibraryPageNoDeps = Html.component({
  events: LibraryPageEvents,
  message: LibraryPageMessage,
  model: LibraryPageModel,
  name: 'LibraryPage',
  props: LibraryPageProps,
  queries: {
    favorites: {
      args: ({ props }) => {
        return startUnder('favorites', props.query);
      },
      onChange: () => {
        return LibraryPageMessage.ChangedImages();
      },
      query: ListFavorites,
    },
    images: {
      args: ({ props }) => {
        return startUnder(undefined, props.query);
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
    });
  },
}).make({
  head: ($) => {
    return [Head.title(libraryLabel($.props.query.filter))];
  },
  init: ($) => {
    return {
      heldQuery: $.props.query,
      listed: 'never',
      shownAt: Option.none(),
    };
  },
  subscriptions: ($) => {
    return shownListing($.props.query, $.queries).pipe(
      settledPage,
      Option.flatMap((page) => {
        return replacedImage(viewerPlace($.props, $.model), pageImages(page), replacedWith);
      }),
      Option.toArray,
    );
  },
  update: {
    ChangedImages: ($) => {
      const listing = shownListing($.props.query, $.queries);

      if (!AsyncResult.isSuccess(listing) || listing.waiting) {
        return $.model;
      }

      const place = viewerPlace($.props, $.model);
      const images = pageImages(listing.value);

      const shown = $.evolve({
        heldQuery: $.props.query,
        listed: LISTED_AFTER[$.model.listed],
        shownAt: Option.orElse(viewerPosition(place, images), () => {
          return $.model.shownAt;
        }),
      });

      return Match.value($.model.listed).pipe(
        Match.when('never', Function.constant(shown)),
        Match.orElse(() => {
          return shown.viewTransition(['library']);
        }),
      );
    },
    OpenedImage: ($, { index }) => {
      const listing = shownListing($.props.query, $.queries);

      if (isHeldFromOtherQuery(listing, $.props, $.model)) {
        return $.model;
      }

      return Option.match(keyAt(listedImages(listing), index), {
        onNone: () => {
          return $.model;
        },
        onSome: (image) => {
          return $.evolve({
            shownAt: Option.some(index),
          }).emit(requestedImage(image));
        },
      });
    },
    ReplacedImage: ($, { image }) => {
      return $.emit(requestedImage(image));
    },
    RequestedCloseViewer: ($) => {
      return $.emit(requestedImage(undefined));
    },
    ShowedViewer: ($, { index }) => {
      const key = keyAt(listedImages(shownListing($.props.query, $.queries)), index);

      if (Predicate.isUndefined($.props.image) || Option.isNone(key)) {
        return $.model;
      }

      return $.evolve({
        shownAt: Option.some(index),
      }).emit(requestedImage(key.value));
    },
  },
  view: (h, model) => {
    const { query } = h.props;

    const libraryImages = libraryImagesProps(shownListing(query, h.queries), query, JOINED_IMAGE_ENTER[model.listed]);

    return PageShell(h, {
      content: [
        ...LibraryImages(h, {
          onOpen: openedAt,
          props: libraryImages,
        }),
        LibraryPageViewer(h, {
          props: {
            libraryImages,
            place: viewerPlace(h.props, model),
          },
        }),
      ],
      heading: [
        LibraryPageHeader(h, {
          props: {
            filter: query.filter,
            libraryImages,
          },
        }),
      ],
    });
  },
});

/**
 * The library page, answering its queries through the Studio RPC client the entry provides: over HTTP in the browser
 * and in process on the server.
 */
export const LibraryPage = LibraryPageNoDeps.pipe(Component.provide([ListFavorites.layer, ListImages.layer]));
