import type { Html } from '@effect/ui/html';
import { LibraryIcon } from '@studio/icons/views/library.ts';
import { StarIcon } from '@studio/icons/views/star.ts';
import { ButtonLink } from '@studio/ui/primitives/button/button.ts';
import { Loading } from '@studio/ui/primitives/loading/loading.ts';
import type { Enter } from '@studio/ui/primitives/motion/motion.ts';
import { Placeholder, type Shown } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Array, Data, DateTime, Match, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { emptyLibraryCopy } from '#src/features/generations/model/library-display.ts';
import { type LibraryFilter, type LibraryQuery, libraryStart } from '#src/features/generations/model/library-query.ts';
import { isEmptyListing } from '#src/features/generations/model/listing-display.ts';
import { type ListingPage, ListingPageSchema, type SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import { ListingEmptyState } from '#src/features/generations/ui/listing-empty-state/listing-empty-state.ts';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { ListingPagination } from '#src/features/generations/ui/listing-pagination/listing-pagination.ts';
import { pageCount, pageImages } from '#src/features/results/model/library-images.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.ts';
import type { ViewerStageProps } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

import styles from '#src/features/results/ui/library-content/library-content.module.css';

/**
 * How many stand-in images the library draws while its page loads, enough to fill a phone screen.
 */
const STAND_IN_IMAGES = 24;

/**
 * A finished image without a preview, the stand-in for each image while the listing loads: a blank tile.
 */
const standInImage = (index: number): typeof SingleCardSchema.Type => {
  return {
    created: DateTime.makeUnsafe(0),
    draftId: DraftIdSchema.make('stand-in'),
    input: {
      prompt: '',
    },
    kind: 'single',
    requestId: RequestIdSchema.make(`stand-in-${index}`),
    resolution: '1k',
    status: 'Ready',
  };
};

/**
 * The listing the library draws while its query has no result: a page of blank images, held by the type checker to
 * the schema of the page the query answers with.
 */
const STAND_IN_PAGE = Placeholder.make(ListingPageSchema, {
  generations: Array.makeBy(STAND_IN_IMAGES, standInImage),
  nextCursor: Option.none(),
});

/**
 * What the library listing shows: the failure's copy when the query failed before it held a page, the empty state of
 * its filter when the loaded page lists no image, and otherwise the page, or its stand-in while it loads. A listing
 * names the library query of its page, so its pagination links within the filter, and how an image that joins it
 * enters.
 */
export type LibraryImagesProps = Data.TaggedEnum<{
  readonly Empty: {
    readonly enter: Enter;
    readonly page: ListingPage;
    readonly query: LibraryQuery;
  };
  readonly Failed: {
    readonly message: string;
  };
  readonly Listed: {
    readonly enter: Enter;
    readonly isWaiting: boolean;
    readonly query: LibraryQuery;
    readonly shown: Shown<ListingPage>;
  };
}>;

/**
 * The constructors and matcher of {@link LibraryImagesProps}.
 */
const LIBRARY_IMAGES = Data.taggedEnum<LibraryImagesProps>();

/**
 * What the viewer shows of a listing without images: nothing.
 */
const NO_VIEWER_IMAGES: Omit<ViewerStageProps, 'shown'> = {
  images: [],
  isPlaceholder: false,
  isWaiting: false,
};

/**
 * The props of the library listing for the listing query's result, the library query of the page it asked for and how
 * an image that joins the listing enters. A refetch that fails keeps the page it held, so only a query that never held
 * one shows its failure.
 */
export const libraryImagesProps = (result: AsyncResult.AsyncResult<ListingPage, StreamFailure>, query: LibraryQuery, enter: Enter): LibraryImagesProps => {
  const shown = Placeholder.of(result, STAND_IN_PAGE);

  if (AsyncResult.isFailure(result) && Placeholder.isPlaceholder(shown)) {
    return LIBRARY_IMAGES.Failed({
      message: causeFailureMessage(result.cause),
    });
  }

  if (!Placeholder.isPlaceholder(shown) && isEmptyListing(shown.value)) {
    return LIBRARY_IMAGES.Empty({
      enter,
      page: shown.value,
      query,
    });
  }

  return LIBRARY_IMAGES.Listed({
    enter,
    isWaiting: result.waiting,
    query,
    shown,
  });
};

/**
 * The image count for the page header: the loaded page's count, a shimmering bar while it loads and nothing once the
 * listing failed.
 */
export const LibraryImagesCount = <Msg>(h: Html.H<Msg>, props: LibraryImagesProps) => {
  return LIBRARY_IMAGES.$match(props, {
    Empty: ({ page }) => {
      return [pageCount(page)];
    },
    Failed: () => {
      return [];
    },
    Listed: ({ shown }) => {
      return [
        Loading.Text(h, {
          props: {
            isPlaceholder: Placeholder.isPlaceholder(shown),
          },
        }).children(pageCount(shown.value)),
      ];
    },
  });
};

/**
 * What the library's viewer shows of the listing: the images of the page shown, whether they are its stand-ins while
 * it loads, and whether the query fetches it again; a failed or empty listing has no image to show.
 */
export const libraryViewerImages = (props: LibraryImagesProps): Omit<ViewerStageProps, 'shown'> => {
  return LIBRARY_IMAGES.$match(props, {
    Empty: () => {
      return NO_VIEWER_IMAGES;
    },
    Failed: () => {
      return NO_VIEWER_IMAGES;
    },
    Listed: ({ isWaiting, shown }) => {
      return {
        images: pageImages(shown.value),
        isPlaceholder: Placeholder.isPlaceholder(shown),
        isWaiting,
      };
    },
  });
};

/**
 * What the image grid draws: the page shown, whether it is the page the listing held while the query fetches another,
 * its library query and how an image that joins it enters.
 */
interface LibraryImagesGridProps {
  readonly enter: Enter;
  readonly isWaiting: boolean;
  readonly query: LibraryQuery;
  readonly shown: Shown<ListingPage>;
}

/**
 * The page's images in a grid sectioned by day, with the links to older and newest images below: the stand-in images
 * while the page loads, inert and announced as loading, and the page held before while the query fetches it again or
 * another, such as after "Older", only busy, so focus survives every refetch; the page decides which presses open an
 * image. Pressing an image reports its position with `openAt`.
 */
const LibraryImagesGrid = <Msg>(h: Html.H<Msg>, { enter, isWaiting, query, shown }: LibraryImagesGridProps, openAt: (index: number) => Msg) => {
  return [
    Loading.Region(h, {
      props: {
        isLoading: Placeholder.isPlaceholder(shown),
        isWaiting,
        label: 'Loading images',
      },
      view: [
        ImageGrid(h, {
          byDay: true,
          enter,
          images: pageImages(shown.value),
          layout: 'images',
          openAt,
        }),
      ],
    }),
    ListingPagination(h, {
      hrefAfter: (cursor) => {
        return libraryPageHref(query.filter, cursor);
      },
      next: shown.value.nextCursor,
      start: libraryStart(query),
    }),
  ];
};

/**
 * The empty state of the library: the favorites point back to every image, the whole library to the chat that
 * composes them.
 */
const LibraryImagesEmptyState = <Msg>(h: Html.H<Msg>, filter: LibraryFilter) => {
  const copy = emptyLibraryCopy(filter);

  return Match.value(filter).pipe(
    Match.when('favorites', () => {
      return ListingEmptyState(h, {
        action: [
          ButtonLink(h, {
            props: {
              href: libraryPageHref(undefined),
              variant: 'secondary',
            },
          }).children('Show all images'),
        ],
        copy,
        icon: [StarIcon(h)],
      });
    }),
    Match.orElse(() => {
      return ListingEmptyState(h, {
        copy,
        icon: [LibraryIcon(h)],
      });
    }),
  );
};

/**
 * The library listing: a presentational view of {@link LibraryImagesProps}, which holds no query of its own and only
 * reports which image to open with `openAt`. The content starts under the page header; a failure shows its copy there
 * as an alert, and an empty listing follows it with the empty state of its filter.
 */
export const LibraryImages = <Msg>(h: Html.H<Msg>, props: LibraryImagesProps, openAt: (index: number) => Msg) => {
  const content = h.div.class(styles.content);

  return LIBRARY_IMAGES.$match(props, {
    Empty: ({ enter, page, query }) => {
      return [
        content.children(
          LibraryImagesGrid(
            h,
            {
              enter,
              isWaiting: false,
              query,
              shown: Placeholder.loaded(page),
            },
            openAt,
          ),
        ),
        LibraryImagesEmptyState(h, query.filter),
      ];
    },
    Failed: ({ message }) => {
      return [content.children(PageInset(h, 'full').children(h.p.attr('role', 'alert').children(message)))];
    },
    Listed: (listed) => {
      return [content.children(LibraryImagesGrid(h, listed, openAt))];
    },
  });
};
