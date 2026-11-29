import type { Html } from '@effect/ui/html';
import { LoadingRegion } from '@studio/ui/primitives/loading/loading.ts';
import { Placeholder, type Shown } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Data, Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { acceptsAdditions, isGenerating } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupAddition } from '#src/features/generations/ui/group-addition/group-addition.ts';
import { groupImages } from '#src/features/results/model/group-images.ts';
import { STAND_IN_GROUP } from '#src/features/results/pages/group-page/group-page-stand-in.ts';
import { GroupComposition } from '#src/features/results/ui/group-composition/group-composition.ts';
import { GroupHero } from '#src/features/results/ui/group-hero/group-hero.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.ts';
import type { ViewerStageProps } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

/**
 * A generation group's state.
 */
type Group = typeof GroupStateSchema.Type;

/**
 * What the group's page shows: the failure's copy when its queries failed before they held the group, and otherwise
 * the group, or its stand-in while it loads, with whether it is fetched again and whether its status is followed.
 */
export type GroupPageContentProps = Data.TaggedEnum<{
  readonly Failed: {
    readonly message: string;
  };
  readonly Shown: {
    readonly isRefreshing: boolean;
    readonly isWaiting: boolean;
    readonly shown: Shown<Group>;
  };
}>;

/**
 * The props of a group the page shows.
 */
type GroupPageShownProps = Extract<
  GroupPageContentProps,
  {
    readonly _tag: 'Shown';
  }
>;

/**
 * The constructors and matcher of {@link GroupPageContentProps}.
 */
const GROUP_PAGE_CONTENT = Data.taggedEnum<GroupPageContentProps>();

/**
 * The page's props for the group its queries hold, the latest of the saved one and the one its progress follows, and
 * whether either is fetched again. A refetch that fails keeps the group held, so only queries that never held one
 * show their failure. "Refresh status" is off while the group generates or its progress opens.
 */
export const groupPageContentProps = (group: AsyncResult.AsyncResult<Group, StreamFailure>, isWaiting: boolean): GroupPageContentProps => {
  const shown = Placeholder.of(group, STAND_IN_GROUP);

  if (AsyncResult.isFailure(group) && Placeholder.isPlaceholder(shown)) {
    return GROUP_PAGE_CONTENT.Failed({
      message: causeFailureMessage(group.cause),
    });
  }

  return GROUP_PAGE_CONTENT.Shown({
    isRefreshing: isWaiting || isGenerating(shown.value),
    isWaiting,
    shown,
  });
};

/**
 * What the viewer shows of a page without its group: nothing.
 */
const NO_VIEWER_IMAGES: Omit<ViewerStageProps, 'shown'> = {
  images: [],
  isPlaceholder: false,
  isWaiting: false,
};

/**
 * What the page's viewer shows of the group: its images, whether they are the stand-in's while it loads, and whether
 * the group is fetched again; a failed page has no image to show.
 */
export const groupViewerImages = GROUP_PAGE_CONTENT.$match({
  Failed: Function.constant(NO_VIEWER_IMAGES),
  Shown: ({ isWaiting, shown }): Omit<ViewerStageProps, 'shown'> => {
    return {
      images: groupImages(shown.value),
      isPlaceholder: Placeholder.isPlaceholder(shown),
      isWaiting,
    };
  },
});

/**
 * Whether the viewer shows the real images: not a placeholder, and not waiting for a fetch again.
 */
const isSettled = ({ isPlaceholder, isWaiting }: Omit<ViewerStageProps, 'shown'>) => {
  return !isPlaceholder && !isWaiting;
};

/**
 * The images of the group once its queries settled on it, which the viewer follows; none while it loads, is fetched
 * again or failed.
 */
export const settledImages = (props: GroupPageContentProps) => {
  const viewer = groupViewerImages(props);

  return Option.liftPredicate(viewer.images, () => {
    return GROUP_PAGE_CONTENT.$is('Shown')(props) && isSettled(viewer);
  });
};

/**
 * Whether "Refresh status" is off: while the group generates or is fetched again; a failed page has none.
 */
export const isStatusRefreshing = GROUP_PAGE_CONTENT.$match({
  Failed: Function.constFalse,
  Shown: (shown) => {
    return shown.isRefreshing;
  },
});

/**
 * The group the content shows once it is no stand-in, for the delete dialog; none while it loads or failed.
 */
export const shownGroup = GROUP_PAGE_CONTENT.$match({
  Failed: () => {
    return Option.none<Group>();
  },
  Shown: ({ shown }) => {
    return Option.liftPredicate(shown.value, () => {
      return !Placeholder.isPlaceholder(shown);
    });
  },
});

/**
 * What the content reports: an image of the grid was pressed, and the hero's "Delete group" and "Refresh status",
 * and the addition submitted every image it asked for.
 */
export interface GroupPageContentOptions<Msg> {
  readonly onAdded: Msg;
  readonly onDelete: Msg;
  readonly onRefresh: Msg;
  readonly openAt: (index: number) => Msg;
}

/**
 * "Add images" while the group takes images and is not the stand-in; nothing otherwise.
 */
const GroupPageAddition = <Msg>(h: Html.H<Msg>, shown: Shown<Group>, onAdded: Msg) => {
  if (Placeholder.isPlaceholder(shown) || !acceptsAdditions(shown.value)) {
    return [];
  }

  return [
    GroupAddition(h, {
      onEmit: {
        Added: Function.constant(onAdded),
      },
      props: {
        group: {
          draftId: shown.value.draftId,
          requestId: shown.value.requestId,
        },
      },
    }),
  ];
};

/**
 * The group's images in a column, newest first, each opening the viewer at its position.
 */
const GroupPageImages = <Msg>(h: Html.H<Msg>, group: Group, openAt: (index: number) => Msg) => {
  return PageInset(h, 'column').children(
    ImageGrid(h, {
      byDay: false,
      enter: 'none',
      images: groupImages(group),
      layout: 'column',
      openAt,
    }),
  );
};

/**
 * The group drawn from its props: the hero, its images in a column, newest first, and the composition they share;
 * the stand-in inert and announced as loading, and the group held while it is fetched again only busy.
 */
const GroupPageShown = <Msg>(h: Html.H<Msg>, { isRefreshing, isWaiting, shown }: GroupPageShownProps, options: GroupPageContentOptions<Msg>) => {
  const isPlaceholder = Placeholder.isPlaceholder(shown);

  return LoadingRegion(h, {
    props: {
      isLoading: isPlaceholder,
      isWaiting,
      label: 'Loading the group',
    },
    view: [
      GroupHero(h, {
        addition: GroupPageAddition(h, shown, options.onAdded),
        onDelete: options.onDelete,
        onRefresh: options.onRefresh,
        props: {
          group: shown.value,
          isPlaceholder,
          isRefreshing,
        },
      }),
      GroupPageImages(h, shown.value, options.openAt),
      GroupComposition(h, {
        props: {
          group: shown.value,
          isPlaceholder,
        },
      }),
    ],
  });
};

/**
 * The content of a group's page: a presentational view of {@link GroupPageContentProps}, which holds no query of its
 * own and reports what its controls ask for; a failure shows its copy as an alert.
 */
export const GroupPageContent = <Msg>(h: Html.H<Msg>, props: GroupPageContentProps, options: GroupPageContentOptions<Msg>) => {
  return GROUP_PAGE_CONTENT.$match(props, {
    Failed: ({ message }) => {
      return PageInset(h, 'column').children(h.p.attr('role', 'alert').children(message));
    },
    Shown: (shown) => {
      return GroupPageShown(h, shown, options);
    },
  });
};
