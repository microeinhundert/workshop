import { Component, Head, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import type { Enter } from '@studio/ui/primitives/motion/motion.ts';
import { Array, Match, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { libraryLabel } from '#src/features/generations/model/library-display.ts';
import { type LibraryFilter, type LibraryQuery, LibraryQuerySchema, libraryStart } from '#src/features/generations/model/library-query.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { pageImages } from '#src/features/results/model/library-images.ts';
import { placeAt, ViewerPlaceSchema, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.ts';
import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.ts';
import { LibraryImages, LibraryImagesCount, type LibraryImagesProps, libraryImagesProps, libraryViewerImages } from '#src/features/results/ui/library-images/library-images.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * What the library page is told: the listing query of its filter wrote a result, an image of the page was opened in
 * the viewer at its position, the viewer was moved to the image at another position, and the viewer was asked to
 * close. A settled page after the first one swaps in under a view transition, so an image that left the listing fades
 * out while the others glide to their new places; the browser host skips it under reduced motion.
 */
export const LibraryPageMessage = UiSchema.TaggedEnum({
  ChangedImages: {},
  ClosedViewer: {},
  OpenedImage: {
    index: Schema.Int,
  },
  ShowedImage: {
    index: Schema.Int,
  },
});

/**
 * Props of the library page: the library query its URL names, where its page starts and the filter of the images it
 * shows, if any.
 */
export const LibraryPageProps = Schema.Struct({
  query: LibraryQuerySchema,
});

/**
 * The library page's UI state: how often its listing query has answered with a page, `never`, `once` or `again`,
 * where the viewer was last (`opened`: the key and position of the image it showed, never a copy of it), and whether
 * the viewer is open (`viewing`). The images of the first page shown are simply there; an image that joins a later
 * one rises into place. A closed viewer keeps its place, so it shows its images while its close plays out.
 */
export const LibraryPageModel = Schema.Struct({
  listed: Schema.Literals(['again', 'never', 'once']),
  opened: Schema.Option(ViewerPlaceSchema),
  viewing: Schema.Boolean,
});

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
 * The arguments of the listing of the given filter: where the page the library query names starts while it names that
 * filter, none otherwise, which leaves the query disabled.
 */
const startUnder = (filter: LibraryFilter, query: LibraryQuery) => {
  return Option.getOrUndefined(
    Option.liftPredicate(libraryStart(query), () => {
      return query.filter === filter;
    }),
  );
};

/**
 * The result of the listing the library query's filter names: the favorites, or every image.
 */
const shownListing = <Result>(query: LibraryQuery, listings: { readonly favorites: Result; readonly images: Result }) => {
  return Match.value(query.filter).pipe(
    Match.when('favorites', () => {
      return listings.favorites;
    }),
    Match.orElse(() => {
      return listings.images;
    }),
  );
};

/**
 * The images of a listing, once it holds a page; none otherwise.
 */
const listedImages = (listing: AsyncResult.AsyncResult<ListingPage, StreamFailure>) => {
  return Option.getOrElse(Option.map(AsyncResult.value(listing), pageImages), Array.empty);
};

/**
 * The viewer of the library's images, open while the page is viewing one of them that the listing still holds, at
 * the image it shows. Its slot for the actions of the image on screen stays empty until the details and actions are
 * ported; their presses will come up to the page as its messages, so a save outlives the viewer.
 */
const LibraryViewer = (h: Html.H<typeof LibraryPageMessage.Type>, libraryImages: LibraryImagesProps, model: typeof LibraryPageModel.Type) => {
  const viewerImages = libraryViewerImages(libraryImages);
  const position = viewerPosition(model.opened, viewerImages.images);

  return ImageViewer(h, {
    actions: () => {
      return [];
    },
    onClose: LibraryPageMessage.ClosedViewer(),
    onShow: (index) => {
      return LibraryPageMessage.ShowedImage({
        index,
      });
    },
    props: {
      ...viewerImages,
      isOpen: model.viewing && Option.isSome(position),
      shown: Option.getOrElse(position, () => {
        return 0;
      }),
    },
  });
};

/**
 * The library page without its query layers: every image, newest first, in an edge-to-edge grid sectioned by day, or
 * only the favorites; its head carries the count and the switch between the two. It reads one page of the listing of
 * its filter at the start its props name and derives the listing's props from the query's result on every render, so
 * its Model holds no copy of fetched data. Pressing an image opens it in the full-screen `ImageViewer` over the page,
 * which follows the image as the listing changes and closes once none of its images is left. A history entry saves it
 * as never listed, with its viewer closed, so after Back the page it restores is simply there again.
 */
export const LibraryPageNoDeps = Html.component({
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
      viewing: false,
    });
  },
}).make({
  head: ($) => {
    return [Head.title(libraryLabel($.props.query.filter))];
  },
  init: () => {
    return {
      listed: 'never',
      opened: Option.none(),
      viewing: false,
    };
  },
  update: {
    ChangedImages: ($) => {
      const listing = shownListing($.props.query, $.queries);

      if (!AsyncResult.isSuccess(listing) || listing.waiting) {
        return $.model;
      }

      const next = $.evolve({
        listed: LISTED_AFTER[$.model.listed],
      });

      return Match.value($.model.listed).pipe(
        Match.when('never', () => {
          return next;
        }),
        Match.orElse(() => {
          return next.viewTransition(['library']);
        }),
      );
    },
    ClosedViewer: ($) => {
      return $.evolve({
        viewing: false,
      });
    },
    OpenedImage: ($, { index }) => {
      return Option.match(placeAt(listedImages(shownListing($.props.query, $.queries)), index), {
        onNone: () => {
          return $.model;
        },
        onSome: (place) => {
          return $.evolve({
            opened: Option.some(place),
            viewing: true,
          });
        },
      });
    },
    ShowedImage: ($, { index }) => {
      return $.evolve({
        opened: Option.orElse(placeAt(listedImages(shownListing($.props.query, $.queries)), index), () => {
          return $.model.opened;
        }),
      });
    },
  },
  view: (h, model) => {
    const { query } = h.props;

    const libraryImages = libraryImagesProps(shownListing(query, h.queries), query, JOINED_IMAGE_ENTER[model.listed]);

    return PageShell(h, {
      content: [
        ...LibraryImages(h, libraryImages, (index) => {
          return LibraryPageMessage.OpenedImage({
            index,
          });
        }),
        LibraryViewer(h, libraryImages, model),
      ],
      heading: [
        PageHeader(h, {
          controls: [
            LibraryFilterSwitch(h, {
              filter: query.filter,
            }),
          ],
          facts: LibraryImagesCount(h, libraryImages),
          props: {
            title: libraryLabel(query.filter),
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
