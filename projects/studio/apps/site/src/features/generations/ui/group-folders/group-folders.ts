import type { Html } from '@effect/ui/html';
import { GroupsIcon } from '@microeinhundert/studio-icons/shared/ui/groups.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { LoadingRegion, LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import type { Enter } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import { Placeholder, type Shown } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Array, Data, type DateTime, Function, Option, Result } from 'effect';
import type { AsyncResult } from 'effect/reactivity';

import { EMPTY_GROUPS_COPY, groupsCount, pageGroups } from '#src/features/generations/model/group-folders.ts';
import { isEmptyListing } from '#src/features/generations/model/listing-display.ts';
import type { GroupCardSchema, ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupFolder } from '#src/features/generations/ui/group-folder/group-folder.ts';
import { STAND_IN_PAGE } from '#src/features/generations/ui/group-folders/group-folders-stand-in.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import type { EmptyListingCopy } from '#src/shared/model/empty-listing-copy.ts';
import type { ListingStart } from '#src/shared/model/listing-start.ts';
import { ListingContent } from '#src/shared/ui/listing-content/listing-content.ts';
import { groupsPageHref, libraryPageHref } from '#src/shared/ui/listing-pages.ts';
import { ListingPagination } from '#src/shared/ui/listing-pagination/listing-pagination.ts';
import { PageFailure } from '#src/shared/ui/page-failure/page-failure.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { PageState } from '#src/shared/ui/page-state/page-state.ts';
import { requireShownResult } from '#src/shared/ui/shown-result.ts';
import { TileGrid } from '#src/shared/ui/tile-grid/tile-grid.ts';

/**
 * What the groups listing shows: the failure's copy when the query failed before it held a page, the empty state when
 * the loaded page lists no group, and otherwise the page, or its stand-in while it loads. A listing names where its
 * page starts, so its pagination can link back to the newest groups, and how a group that joins it enters.
 */
export type GroupFoldersProps = Data.TaggedEnum<{
  readonly Empty: {
    readonly copy: EmptyListingCopy;
    readonly enter: Enter;
    readonly page: ListingPage;
    readonly start: ListingStart;
  };
  readonly Failed: {
    readonly message: string;
  };
  readonly Listed: {
    readonly enter: Enter;
    readonly isWaiting: boolean;
    readonly shown: Shown<ListingPage>;
    readonly start: ListingStart;
    readonly zone: Option.Option<DateTime.TimeZone>;
  };
}>;

/**
 * The constructors and matcher of {@link GroupFoldersProps}.
 */
const GROUP_FOLDERS = Data.taggedEnum<GroupFoldersProps>();

/**
 * What the groups listing's props are told besides the query's result: the start of the page it asked for, how a group
 * that joins the listing enters and the viewer's zone the days of its folders are told in.
 */
export interface GroupFoldersPropsOptions {
  readonly enter: Enter;
  readonly start: ListingStart;
  readonly zone: Option.Option<DateTime.TimeZone>;
}

/**
 * The props of the groups listing for the listing query's result and the options it is told. A refetch that fails keeps
 * the page it held, so only a query that never held one shows its failure.
 */
export const groupFoldersProps = (result: AsyncResult.AsyncResult<ListingPage, StreamFailure>, options: GroupFoldersPropsOptions): GroupFoldersProps => {
  const { enter, start, zone } = options;

  return Result.match(requireShownResult(result, STAND_IN_PAGE), {
    onFailure: (message) => {
      return GROUP_FOLDERS.Failed({
        message,
      });
    },
    onSuccess: (shown) => {
      if (!Placeholder.isPlaceholder(shown) && isEmptyListing(shown.value)) {
        return GROUP_FOLDERS.Empty({
          copy: EMPTY_GROUPS_COPY,
          enter,
          page: shown.value,
          start,
        });
      }

      return GROUP_FOLDERS.Listed({
        enter,
        isWaiting: result.waiting,
        shown,
        start,
        zone,
      });
    },
  });
};

/**
 * Options of {@link GroupFoldersCount}.
 */
export interface GroupFoldersCountOptions {
  /**
   * The props of the count.
   */
  readonly props: GroupFoldersProps;
}

/**
 * Options of {@link GroupFolders}.
 */
export interface GroupFoldersOptions<Msg> {
  /**
   * The press on "Try again" of a failed listing.
   */
  readonly onRetry: Msg;
  /**
   * The props of the folders.
   */
  readonly props: GroupFoldersProps;
}

/**
 * The groups count for the page header: the loaded page's count, a shimmering bar while it loads and nothing once the
 * listing failed.
 */
export const GroupFoldersCount = <Msg>(h: Html.H<Msg>, options: GroupFoldersCountOptions) => {
  return GROUP_FOLDERS.$match(options.props, {
    Empty: ({ page }) => {
      return [groupsCount(page)];
    },
    Failed: Function.constant([]),
    Listed: ({ shown }) => {
      return [
        LoadingText(h, {
          props: {
            isPlaceholder: Placeholder.isPlaceholder(shown),
          },
        }).children(groupsCount(shown.value)),
      ];
    },
  });
};

/**
 * Props of {@link GroupFoldersGrid}: the page shown, whether it is the page the listing held while the query fetches
 * another, where it starts, how a group that joins it enters and the zone its folders' days are told in.
 */
interface GroupFoldersGridProps {
  readonly enter: Enter;
  readonly isWaiting: boolean;
  readonly shown: Shown<ListingPage>;
  readonly start: ListingStart;
  readonly zone: Option.Option<DateTime.TimeZone>;
}

/**
 * Props of {@link GroupFoldersTiles}: the groups of the page, how a folder that joins it enters, and whether they are
 * stand-ins.
 */
interface GroupFoldersTilesProps {
  readonly cards: readonly (typeof GroupCardSchema.Type)[];
  readonly enter: Enter;
  readonly isPlaceholder: boolean;
  readonly zone: Option.Option<DateTime.TimeZone>;
}

/**
 * Options of {@link GroupFoldersTiles}.
 */
interface GroupFoldersTilesOptions {
  /**
   * The props of the tiles.
   */
  readonly props: GroupFoldersTilesProps;
}

/**
 * Options of {@link GroupFoldersGrid}.
 */
interface GroupFoldersGridOptions {
  /**
   * The props of the grid.
   */
  readonly props: GroupFoldersGridProps;
}

/**
 * Options of {@link GroupFoldersEmptyState}.
 */
interface GroupFoldersEmptyStateOptions {
  /**
   * The copy it shows.
   */
  readonly props: EmptyListingCopy;
}

/**
 * The folder grid of the given groups, each entering as `enter` says, drawn as stand-ins while the page loads.
 */
const GroupFoldersTiles = <Msg>(h: Html.H<Msg>, options: GroupFoldersTilesOptions) => {
  const { cards, enter, isPlaceholder, zone } = options.props;

  return TileGrid(h, {
    props: {
      layout: 'folders',
    },
  }).children(
    Array.map(cards, (card, index) => {
      return GroupFolder(h, {
        props: {
          card,
          enter,
          index,
          isPlaceholder,
          zone,
        },
      });
    }),
  );
};

/**
 * The loading region around the page's folders: busy while the query refetches, inert and announced while it loads.
 */
const GroupFoldersRegion = <Msg>(h: Html.H<Msg>, options: GroupFoldersGridOptions) => {
  const { enter, isWaiting, shown, zone } = options.props;
  const isPlaceholder = Placeholder.isPlaceholder(shown);

  return LoadingRegion(h, {
    props: {
      isLoading: isPlaceholder,
      isWaiting,
      label: 'Loading groups',
    },
    view: [
      GroupFoldersTiles(h, {
        props: {
          cards: pageGroups(shown.value),
          enter,
          isPlaceholder,
          zone,
        },
      }),
    ],
  });
};

/**
 * The page's folders in the folder grid, with its pagination below: the stand-in folders while the page loads, and the
 * page held before while the query fetches it again or another, such as after "Older": the stand-ins inert and
 * announced as loading, the page held only busy, so focus and presses survive every refetch.
 */
const GroupFoldersGrid = <Msg>(h: Html.H<Msg>, options: GroupFoldersGridOptions) => {
  const { shown, start } = options.props;

  return [
    PageInset(h, PAGE_INSET.full).children(GroupFoldersRegion(h, options)),
    ListingPagination(h, {
      props: {
        hrefAfter: groupsPageHref,
        next: shown.value.nextCursor,
        previous: shown.value.previousCursor,
        start,
      },
    }),
  ];
};

/**
 * The empty state of the groups listing, pointing to the library.
 */
const GroupFoldersEmptyState = <Msg>(h: Html.H<Msg>, options: GroupFoldersEmptyStateOptions) => {
  return PageState(h, {
    action: [
      ButtonLink(h, {
        props: {
          href: libraryPageHref({}),
          variant: 'secondary',
        },
      }).children('Open library'),
    ],
    icon: [GroupsIcon(h)],
    props: options.props,
  });
};

/**
 * Props of {@link GroupFoldersEmpty}: the page it loaded, where that page starts, how a group that joins it enters and
 * the copy of its empty state.
 */
interface GroupFoldersEmptyProps {
  readonly copy: EmptyListingCopy;
  readonly enter: Enter;
  readonly page: ListingPage;
  readonly start: ListingStart;
}

/**
 * Options of {@link GroupFoldersEmpty}.
 */
interface GroupFoldersEmptyOptions {
  /**
   * The props of the empty state.
   */
  readonly props: GroupFoldersEmptyProps;
}

/**
 * An empty groups listing: the loaded page's grid, with its pagination, followed by the empty state.
 */
const GroupFoldersEmpty = <Msg>(h: Html.H<Msg>, options: GroupFoldersEmptyOptions) => {
  const { copy, enter, page, start } = options.props;

  return [
    ListingContent(h).children(
      GroupFoldersGrid(h, {
        props: {
          enter,
          isWaiting: false,
          shown: Placeholder.loaded(page),
          start,
          zone: Option.none(),
        },
      }),
    ),
    PageInset(h, PAGE_INSET.full).children(
      GroupFoldersEmptyState(h, {
        props: copy,
      }),
    ),
  ];
};

/**
 * The groups listing: a presentational view of {@link GroupFoldersProps}, which holds no query of its own. The content
 * sits below the page header; a failure shows its copy there as an alert, and an empty listing follows it with its
 * empty state.
 */
export const GroupFolders = <Msg>(h: Html.H<Msg>, options: GroupFoldersOptions<Msg>) => {
  return GROUP_FOLDERS.$match(options.props, {
    Empty: (empty) => {
      return GroupFoldersEmpty(h, {
        props: empty,
      });
    },
    Failed: (failed) => {
      return [
        ListingContent(h).children(
          PageInset(h, PAGE_INSET.full).children(
            PageFailure(h, {
              onRetry: options.onRetry,
              props: failed,
            }),
          ),
        ),
      ];
    },
    Listed: (listed) => {
      return [
        ListingContent(h).children(
          GroupFoldersGrid(h, {
            props: listed,
          }),
        ),
      ];
    },
  });
};
