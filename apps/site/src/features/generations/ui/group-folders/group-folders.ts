import type { Html } from '@effect/ui/html';
import { Loading } from '@studio/ui/primitives/loading/loading.ts';
import { Placeholder, type Shown } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Array, Data, DateTime, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { EMPTY_GROUPS_COPY, groupsCount, pageGroups } from '#src/features/generations/model/group-folders.ts';
import { type EmptyListingCopy, isEmptyListing } from '#src/features/generations/model/listing-display.ts';
import { type GroupCardSchema, type ListingPage, ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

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
 * the loaded page lists no group, and otherwise the page, or its stand-in while it loads.
 */
export type GroupFoldersProps = Data.TaggedEnum<{
  readonly Empty: {
    readonly copy: EmptyListingCopy;
  };
  readonly Failed: {
    readonly message: string;
  };
  readonly Listed: {
    readonly shown: Shown<ListingPage>;
  };
}>;

/**
 * The constructors and matcher of {@link GroupFoldersProps}.
 */
const GROUP_FOLDERS = Data.taggedEnum<GroupFoldersProps>();

/**
 * The props of the groups listing for the listing query's result. A refetch that fails keeps the page it held, so only
 * a query that never held one shows its failure.
 */
export const groupFoldersProps = (result: AsyncResult.AsyncResult<ListingPage, StreamFailure>): GroupFoldersProps => {
  const shown = Placeholder.of(result, STAND_IN_PAGE);

  if (AsyncResult.isFailure(result) && Placeholder.isPlaceholder(shown)) {
    return GROUP_FOLDERS.Failed({
      message: causeFailureMessage(result.cause),
    });
  }

  if (!Placeholder.isPlaceholder(shown) && isEmptyListing(shown.value)) {
    return GROUP_FOLDERS.Empty({
      copy: EMPTY_GROUPS_COPY,
    });
  }

  return GROUP_FOLDERS.Listed({
    shown,
  });
};

/**
 * One group of the listing: its prompt and member count, linking to the group's page once loaded. A stand-in links
 * nowhere and draws its text as shimmering bars.
 */
const GroupFolder = <Msg>(h: Html.H<Msg>, group: typeof GroupCardSchema.Type, isPlaceholder: boolean) => {
  const leaf = {
    isPlaceholder,
  };

  return h.li.key(group.requestId).children(
    h.a.attr('href', isPlaceholder ? undefined : group.viewUrl).children(
      Loading.Text(h, {
        props: leaf,
      }).children(group.input?.prompt ?? 'Untitled group'),
      Loading.Text(h, {
        props: leaf,
      }).children(`${group.count} images`),
    ),
  );
};

/**
 * The groups listing while it lists groups: the count and one folder per group, drawn from the stand-in page and
 * inert while it loads.
 */
const ListedGroupFolders = <Msg>(h: Html.H<Msg>, shown: Shown<ListingPage>) => {
  const isPlaceholder = Placeholder.isPlaceholder(shown);

  return Loading.Region(h, {
    props: {
      isLoading: isPlaceholder,
      label: 'Loading groups',
    },
    view: [
      Loading.Text(h, {
        props: {
          isPlaceholder,
        },
      }).children(groupsCount(shown.value)),
      h.ul.children(
        Array.map(pageGroups(shown.value), (group) => {
          return GroupFolder(h, group, isPlaceholder);
        }),
      ),
    ],
  });
};

/**
 * The groups listing: a presentational view of {@link GroupFoldersProps}, which holds no query of its own. A failure
 * shows its copy as an alert and an empty listing its empty state.
 */
export const GroupFolders = <Msg>(h: Html.H<Msg>, props: GroupFoldersProps) => {
  return GROUP_FOLDERS.$match(props, {
    Empty: ({ copy }) => {
      return h.section.children(h.h2.children(copy.title), h.p.children(copy.text), h.p.children(copy.note));
    },
    Failed: ({ message }) => {
      return h.p.attr('role', 'alert').children(message);
    },
    Listed: ({ shown }) => {
      return ListedGroupFolders(h, shown);
    },
  });
};
