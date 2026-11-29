import type { Html } from '@effect/ui/html';
import { GroupsIcon } from '@studio/icons/views/groups.ts';
import { ButtonLink } from '@studio/ui/primitives/button/button.ts';
import { LoadingRegion, LoadingText } from '@studio/ui/primitives/loading/loading.ts';
import type { Enter } from '@studio/ui/primitives/motion/motion.ts';
import { Placeholder, type Shown } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Array, Data, DateTime, Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { EMPTY_GROUPS_COPY, groupsCount, pageGroups } from '#src/features/generations/model/group-folders.ts';
import { type EmptyListingCopy, isEmptyListing } from '#src/features/generations/model/listing-display.ts';
import type { ListingStart } from '#src/features/generations/model/listing-start.ts';
import { type GroupCardSchema, type ListingPage, ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { GroupFolder } from '#src/features/generations/ui/group-folder/group-folder.ts';
import { ListingEmptyState } from '#src/features/generations/ui/listing-empty-state/listing-empty-state.ts';
import { groupsPageHref, libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { ListingPagination } from '#src/features/generations/ui/listing-pagination/listing-pagination.ts';
import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { TileGrid } from '#src/shared/ui/tile-grid/tile-grid.ts';

import styles from '#src/features/generations/ui/group-folders/group-folders.module.css';

/**
 * A group card of typical size, the stand-in for each group while the listing loads.
 */
const standInGroup = (index: number): typeof GroupCardSchema.Type => {
  return {
    count: 4,
    counts: {
      active: 0,
      deleted: 0,
      failed: 0,
      ready: 4,
      unknown: 0,
    },
    coverRequestId: Option.none(),
    created: DateTime.makeUnsafe(0),
    draftId: DraftIdSchema.make('stand-in'),
    input: {
      prompt: 'A person composed from a portrait and an outfit',
    },
    kind: 'group',
    requestId: RequestIdSchema.make(`stand-in-${index}`),
    resolution: '1k',
    status: 'Ready',
    viewUrl: '',
  };
};

/**
 * The listing the groups page draws while its query has no result: a page of three typical groups, held by the type
 * checker to the schema of the page the query answers with.
 */
const STAND_IN_PAGE = Placeholder.make(ListingPageSchema, {
  generations: Array.makeBy(3, standInGroup),
  nextCursor: Option.none(),
});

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
  };
}>;

/**
 * The constructors and matcher of {@link GroupFoldersProps}.
 */
const GROUP_FOLDERS = Data.taggedEnum<GroupFoldersProps>();

/**
 * The props of the groups listing for the listing query's result, the start of the page it asked for and how a group
 * that joins the listing enters. A refetch that fails keeps the page it held, so only a query that never held one
 * shows its failure.
 */
export const groupFoldersProps = (result: AsyncResult.AsyncResult<ListingPage, StreamFailure>, start: ListingStart, enter: Enter): GroupFoldersProps => {
  const shown = Placeholder.of(result, STAND_IN_PAGE);

  if (AsyncResult.isFailure(result) && Placeholder.isPlaceholder(shown)) {
    return GROUP_FOLDERS.Failed({
      message: causeFailureMessage(result.cause),
    });
  }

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
  });
};

/**
 * The groups count for the page header: the loaded page's count, a shimmering bar while it loads and nothing once the
 * listing failed.
 */
export const GroupFoldersCount = <Msg>(h: Html.H<Msg>, props: GroupFoldersProps) => {
  return GROUP_FOLDERS.$match(props, {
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
 * What the folder grid draws: the page shown, whether it is the page the listing held while the query fetches another,
 * where it starts and how a group that joins it enters.
 */
interface GroupFoldersGridProps {
  readonly enter: Enter;
  readonly isWaiting: boolean;
  readonly shown: Shown<ListingPage>;
  readonly start: ListingStart;
}

/**
 * What the folder grid draws: the groups of the page, how a folder that joins it enters, and whether they are stand-ins.
 */
interface GroupFoldersTilesProps {
  readonly cards: readonly (typeof GroupCardSchema.Type)[];
  readonly enter: Enter;
  readonly isPlaceholder: boolean;
}

/**
 * The folder grid of the given groups, each entering as `enter` says, drawn as stand-ins while the page loads.
 */
const GroupFoldersTiles = <Msg>(h: Html.H<Msg>, { cards, enter, isPlaceholder }: GroupFoldersTilesProps) => {
  return TileGrid(h, 'folders').children(
    Array.map(cards, (card, index) => {
      return GroupFolder(h, {
        card,
        enter,
        index,
        isPlaceholder,
      });
    }),
  );
};

/**
 * The page's folders in the folder grid, with its pagination below: the stand-in folders while the page loads, and the
 * page held before while the query fetches it again or another, such as after "Older": the stand-ins inert and
 * announced as loading, the page held only busy, so focus and presses survive every refetch.
 */
const GroupFoldersGrid = <Msg>(h: Html.H<Msg>, { enter, isWaiting, shown, start }: GroupFoldersGridProps) => {
  const isPlaceholder = Placeholder.isPlaceholder(shown);

  return [
    PageInset(h, 'full').children(
      LoadingRegion(h, {
        props: {
          isLoading: isPlaceholder,
          isWaiting,
          label: 'Loading groups',
        },
        view: [
          GroupFoldersTiles(h, {
            cards: pageGroups(shown.value),
            enter,
            isPlaceholder,
          }),
        ],
      }),
    ),
    ListingPagination(h, {
      hrefAfter: groupsPageHref,
      next: shown.value.nextCursor,
      start,
    }),
  ];
};

/**
 * The empty state of the groups listing, pointing to the library.
 */
const GroupFoldersEmptyState = <Msg>(h: Html.H<Msg>, copy: EmptyListingCopy) => {
  return ListingEmptyState(h, {
    action: [
      ButtonLink(h, {
        props: {
          href: libraryPageHref(undefined),
          variant: 'secondary',
        },
      }).children('Open library'),
    ],
    copy,
    icon: [GroupsIcon(h)],
  });
};

/**
 * The groups listing: a presentational view of {@link GroupFoldersProps}, which holds no query of its own. The content
 * sits below the page header; a failure shows its copy there as an alert, and an empty listing follows it with its
 * empty state.
 */
export const GroupFolders = <Msg>(h: Html.H<Msg>, props: GroupFoldersProps) => {
  const content = h.div.class(styles.content);

  return GROUP_FOLDERS.$match(props, {
    Empty: ({ copy, enter, page, start }) => {
      return [
        content.children(
          GroupFoldersGrid(h, {
            enter,
            isWaiting: false,
            shown: Placeholder.loaded(page),
            start,
          }),
        ),
        GroupFoldersEmptyState(h, copy),
      ];
    },
    Failed: ({ message }) => {
      return [content.children(PageInset(h, 'full').children(h.p.attr('role', 'alert').children(message)))];
    },
    Listed: (listed) => {
      return [content.children(GroupFoldersGrid(h, listed))];
    },
  });
};
