import { Component, Head, Subscription, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import type { Enter } from '@studio/ui/primitives/motion/motion.ts';
import { Equal, Match, Option, Schema, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { libraryLabel } from '#src/features/generations/model/library-display.ts';
import { isSameLibraryQuery, LibraryQuerySchema } from '#src/features/generations/model/library-query.ts';
import { pageImages } from '#src/features/results/model/library-images.ts';
import { type LibraryListing, listedImages, settledPage, shownListing, startUnder } from '#src/features/results/model/library-listings.ts';
import { type ImageKey, ImageKeySchema, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { keyAt, type ViewerPlace, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.ts';
import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.ts';
import { LibraryImages, LibraryImagesCount, type LibraryImagesProps, libraryImagesProps, libraryViewerImages } from '#src/features/results/ui/library-images/library-images.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * What the library page is told: the listing query of its filter wrote a result, an image of the page was opened in
 * the viewer at its position, the image its address names left the settled listing for the image that took its place,
 * or none, the viewer was moved to the image at another position, and the viewer asked to close. A settled page after the first one swaps in under a view transition, so an image that left the listing fades
 * out while the others glide to their new places; the browser host skips it under reduced motion.
 */
export const LibraryPageMessage = UiSchema.TaggedEnum({
  ChangedImages: {},
  OpenedImage: {
    index: Schema.Int,
  },
  ReplacedImage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedCloseViewer: {},
  ShowedImage: {
    index: Schema.Int,
  },
});

/**
 * What the library page asks of the page that holds its address: to name the image the viewer shows (`?image=`), or
 * none once the viewer closes, so the address is the only copy of which image is open.
 */
export const LibraryPageEvents = UiSchema.TaggedEnum({
  RequestedImage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
});

/**
 * The request that the page's address name the given image, or none.
 */
const requestedImage = (image: ImageKey | undefined) => {
  return LibraryPageEvents.RequestedImage({
    image,
  });
};

/**
 * Props of the library page: the library query its URL names, where its page starts and the filter of the images it
 * shows, if any, and the image its address opens in the viewer, if any.
 */
export const LibraryPageProps = Schema.Struct({
  image: Schema.optionalKey(ImageKeySchema),
  query: LibraryQuerySchema,
});

/**
 * The library page's UI state: how often its listing query has answered with a page, `never`, `once` or `again`, the
 * library query of the page its listing holds or first fetches (`heldQuery`), so a press on a page held while another
 * query's page loads is told apart from one on the page the query names, and the position the viewer last showed an
 * image at (`shownAt`), never a copy of it: the address names the image. The images of the first page shown are simply
 * there; an image that joins a later one rises into place. A closed viewer keeps its position, so it shows its images
 * while its close plays out, and the neighbour of an image that left the listing takes its place.
 */
export const LibraryPageModel = Schema.Struct({
  heldQuery: LibraryQuerySchema,
  listed: Schema.Literals(['again', 'never', 'once']),
  shownAt: Schema.Option(Schema.Int),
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
 * Where the viewer of the library page is: at the image its address names, and the position it last showed.
 */
const placeOf = (props: typeof LibraryPageProps.Type, model: typeof LibraryPageModel.Type): ViewerPlace => {
  return {
    index: model.shownAt,
    key: Option.fromUndefinedOr(props.image),
  };
};

/**
 * The key the address must name once a settled listing no longer holds the image it names: the image that took its
 * place, or none once no image is left; nothing while the address names no image or one the listing holds.
 */
const followedKey = (place: ViewerPlace, images: readonly ViewerImage[]) => {
  const shown = Option.flatMap(viewerPosition(place, images), (position) => {
    return keyAt(images, position);
  });

  return Option.filter(Option.as(place.key, shown), (key) => {
    return !Equal.equals(key, place.key);
  });
};

/**
 * Whether the listing shown is the page held from another library query while that query's page loads, as after
 * "Older": its images are not the page the address names, so a press on one is not taken as opening it.
 */
const isHeldFromOtherQuery = (listing: LibraryListing, props: typeof LibraryPageProps.Type, model: typeof LibraryPageModel.Type) => {
  return listing.waiting && !isSameLibraryQuery(model.heldQuery, props.query);
};

/**
 * The image that took the place of the one the address names once the settled listing no longer holds it, or none once
 * no image is left, as one message keyed on the image named and the one that follows it; nothing while the listing
 * loads or holds the named image. Subscriptions never run on the server, so the address is corrected only in the
 * browser, where the issuer of the correction runs.
 */
const replacedImage = (place: ViewerPlace, images: readonly ViewerImage[]) => {
  return Option.map(followedKey(place, images), (followed) => {
    return Subscription.make('replaced-image', [Option.getOrNull(place.key), Option.getOrNull(followed)], ([, image]) => {
      return Stream.make(
        LibraryPageMessage.ReplacedImage({
          image: Option.getOrUndefined(Option.fromNullOr(image)),
        }),
      );
    });
  });
};

/**
 * The viewer of the library's images, open while the address names one of them that the listing holds, or the
 * neighbour that took its place, at the image it shows. Its slot for the actions of the image on screen stays empty until the details and actions are
 * ported; their presses will come up to the page as its messages, so a save outlives the viewer.
 */
const LibraryViewer = (h: Html.H<typeof LibraryPageMessage.Type>, libraryImages: LibraryImagesProps, place: ViewerPlace) => {
  const viewerImages = libraryViewerImages(libraryImages);
  const position = viewerPosition(place, viewerImages.images);

  return ImageViewer(h, {
    actions: () => {
      return [];
    },
    onClose: LibraryPageMessage.RequestedCloseViewer(),
    onShow: (index) => {
      return LibraryPageMessage.ShowedImage({
        index,
      });
    },
    props: {
      ...viewerImages,
      isOpen: Option.isSome(place.key) && Option.isSome(position),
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
    return Option.toArray(
      Option.flatMap(settledPage(shownListing($.props.query, $.queries)), (page) => {
        return replacedImage(placeOf($.props, $.model), pageImages(page));
      }),
    );
  },
  update: {
    ChangedImages: ($) => {
      const listing = shownListing($.props.query, $.queries);

      if (!AsyncResult.isSuccess(listing) || listing.waiting) {
        return $.model;
      }

      const place = placeOf($.props, $.model);
      const images = pageImages(listing.value);

      const shown = $.evolve({
        heldQuery: $.props.query,
        listed: LISTED_AFTER[$.model.listed],
        shownAt: Option.orElse(viewerPosition(place, images), () => {
          return $.model.shownAt;
        }),
      });

      return Match.value($.model.listed).pipe(
        Match.when('never', () => {
          return shown;
        }),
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
    ShowedImage: ($, { index }) => {
      const key = keyAt(listedImages(shownListing($.props.query, $.queries)), index);

      if ($.props.image === undefined || Option.isNone(key)) {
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
        ...LibraryImages(h, libraryImages, (index) => {
          return LibraryPageMessage.OpenedImage({
            index,
          });
        }),
        LibraryViewer(h, libraryImages, placeOf(h.props, model)),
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
