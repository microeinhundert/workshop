import type { Html } from '@effect/ui/html';
import { LibraryIcon } from '@microeinhundert/studio-icons/shared/ui/library.ts';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { LoadingRegion, LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Placeholder, type Shown } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Data, Function, Match, Result } from 'effect';
import type { AsyncResult } from 'effect/reactivity';

import { emptyLibraryCopy } from '#src/features/generations/model/library-display.ts';
import { isEmptyListing } from '#src/features/generations/model/listing-display.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { pageCount, pageImages } from '#src/features/results/model/library-images.ts';
import type { ImageGridState } from '#src/features/results/ui/image-grid/image-grid-state.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.ts';
import { STAND_IN_PAGE } from '#src/features/results/ui/library-images/library-images-stand-in.ts';
import type { ViewerStageProps } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { type LibraryQuery, libraryStart } from '#src/shared/model/library-query.ts';
import { ListingContent } from '#src/shared/ui/listing-content/listing-content.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';
import { ListingPagination } from '#src/shared/ui/listing-pagination/listing-pagination.ts';
import { PageFailure, type PageFailureOptions } from '#src/shared/ui/page-failure/page-failure.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { PageState } from '#src/shared/ui/page-state/page-state.ts';
import { requireShownResult } from '#src/shared/ui/shown-result.ts';

/**
 * What the library listing shows: the failure's copy when the query failed before it held a page, the empty state of
 * its filter when the loaded page lists no image, and otherwise the page, or its stand-in while it loads. A listing
 * names the library query of its page, so its pagination links within the filter.
 */
export type LibraryImagesProps = Data.TaggedEnum<{
  readonly Empty: {
    readonly page: ListingPage;
    readonly query: LibraryQuery;
  };
  readonly Failed: {
    readonly message: string;
  };
  readonly Listed: {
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
 * The props of the library listing for the listing query's result, the library query of the page it asked for. A refetch
 * that fails keeps the page it held, so only a query that never held one shows its failure.
 */
export const libraryImagesProps = (result: AsyncResult.AsyncResult<ListingPage, StreamFailure>, query: LibraryQuery): LibraryImagesProps => {
  return Result.match(requireShownResult(result, STAND_IN_PAGE), {
    onFailure: (message) => {
      return LIBRARY_IMAGES.Failed({
        message,
      });
    },
    onSuccess: (shown) => {
      if (!Placeholder.isPlaceholder(shown) && isEmptyListing(shown.value)) {
        return LIBRARY_IMAGES.Empty({
          page: shown.value,
          query,
        });
      }

      return LIBRARY_IMAGES.Listed({
        isWaiting: result.waiting,
        query,
        shown,
      });
    },
  });
};

/**
 * Options of {@link LibraryImagesCount}.
 */
export interface LibraryImagesCountOptions {
  /**
   * The props of the count.
   */
  readonly props: LibraryImagesProps;
}

/**
 * Props of {@link LibraryImages}: the listing and the state of its grid, which says how an image that joins it enters
 * and which tile opened the viewer over it.
 */
export interface LibraryImagesViewProps {
  readonly listing: LibraryImagesProps;
  readonly state: ImageGridState;
}

/**
 * Options of {@link LibraryImages}.
 */
export interface LibraryImagesOptions<Msg> {
  /**
   * The press that opens an image at its position.
   */
  readonly onOpen: (index: number) => Msg;
  /**
   * The press on "Try again" of a failed listing.
   */
  readonly onRetry: Msg;
  /**
   * The props of the images.
   */
  readonly props: LibraryImagesViewProps;
}

/**
 * The image count for the page header: the loaded page's count, a shimmering bar while it loads and nothing once the
 * listing failed.
 */
export const LibraryImagesCount = <Msg>(h: Html.H<Msg>, options: LibraryImagesCountOptions) => {
  return LIBRARY_IMAGES.$match(options.props, {
    Empty: ({ page }) => {
      return [pageCount(page)];
    },
    Failed: Function.constant([]),
    Listed: ({ shown }) => {
      return [
        LoadingText(h, {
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
    Empty: Function.constant(NO_VIEWER_IMAGES),
    Failed: Function.constant(NO_VIEWER_IMAGES),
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
 * Props of {@link LibraryImagesGrid}: the page shown, whether it is the page the listing held while the query fetches
 * another, its library query and the state of its grid.
 */
interface LibraryImagesGridProps {
  readonly isWaiting: boolean;
  readonly query: LibraryQuery;
  readonly shown: Shown<ListingPage>;
  readonly state: ImageGridState;
}

/**
 * Options of {@link LibraryImagesGrid}.
 */
interface LibraryImagesGridOptions<Msg> {
  /**
   * The press that opens an image at its position.
   */
  readonly onOpen: (index: number) => Msg;
  /**
   * The props of the grid.
   */
  readonly props: LibraryImagesGridProps;
}

/**
 * Options of {@link LibraryImagesEmptyState}.
 */
interface LibraryImagesEmptyStateOptions {
  /**
   * The filter whose empty state it draws.
   */
  readonly props: LibraryFilter;
}

/**
 * The loading region around the page's images, sectioned by day: busy while the query refetches, inert and announced
 * while it loads.
 */
const LibraryImagesRegion = <Msg>(h: Html.H<Msg>, options: LibraryImagesGridOptions<Msg>) => {
  const { isWaiting, shown, state } = options.props;

  return LoadingRegion(h, {
    props: {
      isLoading: Placeholder.isPlaceholder(shown),
      isWaiting,
      label: 'Loading images',
    },
    view: [
      ImageGrid(h, {
        onOpen: options.onOpen,
        props: {
          byDay: true,
          images: pageImages(shown.value),
          layout: 'images',
          state,
        },
      }),
    ],
  });
};

/**
 * The page's images in a grid sectioned by day, with the links to older and newest images below: the stand-in images
 * while the page loads, inert and announced as loading, and the page held before while the query fetches it again or
 * another, such as after "Older", only busy, so focus survives every refetch; the page decides which presses open an
 * image. Pressing an image reports its position with `onOpen`.
 */
const LibraryImagesGrid = <Msg>(h: Html.H<Msg>, options: LibraryImagesGridOptions<Msg>) => {
  const { query, shown } = options.props;

  return [
    LibraryImagesRegion(h, options),
    ListingPagination(h, {
      props: {
        hrefAfter: (cursor) => {
          return libraryPageHref(query.filter, cursor);
        },
        next: shown.value.nextCursor,
        start: libraryStart(query),
      },
    }),
  ];
};

/**
 * The empty state of the library: the favorites point back to every image, the whole library to the chat that
 * composes them.
 */
const LibraryImagesEmptyState = <Msg>(h: Html.H<Msg>, options: LibraryImagesEmptyStateOptions) => {
  const copy = emptyLibraryCopy(options.props);

  return Match.value(options.props).pipe(
    Match.when('favorites', () => {
      return PageState(h, {
        action: [
          ButtonLink(h, {
            props: {
              href: libraryPageHref(undefined),
              variant: 'secondary',
            },
          }).children('Show all images'),
        ],
        icon: [StarIcon(h)],
        props: copy,
      });
    }),
    Match.orElse(() => {
      return PageState(h, {
        icon: [LibraryIcon(h)],
        props: copy,
      });
    }),
  );
};

/**
 * Props of {@link LibraryImagesEmpty}: the page it loaded, its library query and the state of its grid.
 */
interface LibraryImagesEmptyProps {
  readonly page: ListingPage;
  readonly query: LibraryQuery;
  readonly state: ImageGridState;
}

/**
 * Options of {@link LibraryImagesEmpty}.
 */
interface LibraryImagesEmptyOptions<Msg> {
  /**
   * The press that opens an image at its position.
   */
  readonly onOpen: (index: number) => Msg;
  /**
   * The props of the empty state.
   */
  readonly props: LibraryImagesEmptyProps;
}

/**
 * An empty library listing: the loaded page's grid, with its pagination, followed by the empty state of its filter.
 */
const LibraryImagesEmpty = <Msg>(h: Html.H<Msg>, options: LibraryImagesEmptyOptions<Msg>) => {
  const { page, query, state } = options.props;

  return [
    ListingContent(h).children(
      LibraryImagesGrid(h, {
        onOpen: options.onOpen,
        props: {
          isWaiting: false,
          query,
          shown: Placeholder.loaded(page),
          state,
        },
      }),
    ),
    PageInset(h, PAGE_INSET.full).children(
      LibraryImagesEmptyState(h, {
        props: query.filter,
      }),
    ),
  ];
};

/**
 * A listing that failed: the failure's copy, and "Try again".
 */
const LibraryImagesFailed = <Msg>(h: Html.H<Msg>, options: PageFailureOptions<Msg>) => {
  return [ListingContent(h).children(PageInset(h, PAGE_INSET.full).children(PageFailure(h, options)))];
};

/**
 * A listed page: its grid, with its pagination, in the content.
 */
const LibraryImagesListed = <Msg>(h: Html.H<Msg>, options: LibraryImagesGridOptions<Msg>) => {
  return [ListingContent(h).children(LibraryImagesGrid(h, options))];
};

/**
 * The library listing: a presentational view of {@link LibraryImagesProps}, which holds no query of its own and only
 * reports which image to open with `onOpen`. The content starts under the page header; a failure shows its copy there
 * as an alert, and an empty listing follows it with the empty state of its filter.
 */
export const LibraryImages = <Msg>(h: Html.H<Msg>, options: LibraryImagesOptions<Msg>) => {
  const { onOpen } = options;
  const { listing, state } = options.props;

  return LIBRARY_IMAGES.$match(listing, {
    Empty: (empty) => {
      return LibraryImagesEmpty(h, {
        onOpen,
        props: {
          ...empty,
          state,
        },
      });
    },
    Failed: (failed) => {
      return LibraryImagesFailed(h, {
        onRetry: options.onRetry,
        props: failed,
      });
    },
    Listed: (listed) => {
      return LibraryImagesListed(h, {
        onOpen,
        props: {
          ...listed,
          state,
        },
      });
    },
  });
};
