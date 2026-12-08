import type { Html } from '@effect/ui/html';
import { LoadingRegion } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Placeholder, type Shown } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Data, type DateTime, Function, Option, Result } from 'effect';
import type { AsyncResult } from 'effect/reactivity';

import { acceptsAdditions, isGenerating } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupAddition } from '#src/features/generations/ui/group-addition/group-addition.ts';
import { groupImages } from '#src/features/results/model/group-images.ts';
import { GroupComposition } from '#src/features/results/ui/group-composition/group-composition.ts';
import { GroupHero } from '#src/features/results/ui/group-hero/group-hero.ts';
import type { ImageGridState } from '#src/features/results/ui/image-grid/image-grid-state.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.ts';
import type { ViewerStageProps } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import { STAND_IN_GROUP } from '#src/pages/groups/group-page/group-page-stand-in.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { PageFailure } from '#src/shared/ui/page-failure/page-failure.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { requireShownResult } from '#src/shared/ui/shown-result.ts';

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
  return Result.match(requireShownResult(group, STAND_IN_GROUP), {
    onFailure: (message) => {
      return GROUP_PAGE_CONTENT.Failed({
        message,
      });
    },
    onSuccess: (shown) => {
      return GROUP_PAGE_CONTENT.Shown({
        isRefreshing: isWaiting || isGenerating(shown.value),
        isWaiting,
        shown,
      });
    },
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
 * Props of {@link GroupPageContent}: the content, and the state of its grid, which says which tile opened the viewer
 * over it, and the viewer's zone the hero's day is told in.
 */
export interface GroupPageContentViewProps {
  readonly content: GroupPageContentProps;
  readonly state: ImageGridState;
  readonly zone: Option.Option<DateTime.TimeZone>;
}

/**
 * Options of {@link GroupPageContent}.
 */
export interface GroupPageContentOptions<Msg> {
  /**
   * The message the addition sends once it submitted every image it asked for.
   */
  readonly onAdded: Msg;
  /**
   * The message of the hero's "Delete group".
   */
  readonly onDelete: Msg;
  /**
   * The message a press on an image of the grid sends.
   */
  readonly onOpen: (index: number) => Msg;
  /**
   * The message of the hero's "Refresh status".
   */
  readonly onRefresh: Msg;
  /**
   * The message of "Try again" of a failed page.
   */
  readonly onRetry: Msg;
  /**
   * The props of {@link GroupPageContent}.
   */
  readonly props: GroupPageContentViewProps;
}

/**
 * Options of {@link GroupPageShown}: what the content reports, and the props of the group shown with the state of its
 * grid.
 */
interface GroupPageShownOptions<Msg> extends Omit<GroupPageContentOptions<Msg>, 'props'> {
  readonly props: GroupPageShownProps & {
    readonly state: ImageGridState;
    readonly zone: Option.Option<DateTime.TimeZone>;
  };
}

/**
 * Options of {@link GroupPageAddition}.
 */
interface GroupPageAdditionOptions<Msg> {
  /**
   * The message sent once the addition submitted every image.
   */
  readonly onAdded: Msg;
  /**
   * The group shown.
   */
  readonly props: Shown<Group>;
}

/**
 * Props of {@link GroupPageImages}: the group and the state of its grid.
 */
interface GroupPageImagesProps {
  readonly group: Group;
  readonly state: ImageGridState;
}

/**
 * Options of {@link GroupPageImages}.
 */
interface GroupPageImagesOptions<Msg> {
  /**
   * The message a press that opens an image at its position sends.
   */
  readonly onOpen: (index: number) => Msg;
  /**
   * The props of {@link GroupPageImages}.
   */
  readonly props: GroupPageImagesProps;
}

/**
 * "Add images" while the group takes images and is not the stand-in; nothing otherwise.
 */
const GroupPageAddition = <Msg>(h: Html.H<Msg>, options: GroupPageAdditionOptions<Msg>) => {
  const { onAdded, props: shown } = options;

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
const GroupPageImages = <Msg>(h: Html.H<Msg>, options: GroupPageImagesOptions<Msg>) => {
  return PageInset(h, PAGE_INSET.column).children(
    ImageGrid(h, {
      onOpen: options.onOpen,
      props: {
        byDay: false,
        images: groupImages(options.props.group),
        layout: 'column',
        state: options.props.state,
      },
    }),
  );
};

/**
 * The hero of the group shown, with its status and controls, and "Add images" while the group takes images.
 */
const GroupPageHero = <Msg>(h: Html.H<Msg>, options: GroupPageShownOptions<Msg>) => {
  const { isRefreshing, shown, zone } = options.props;

  return GroupHero(h, {
    addition: GroupPageAddition(h, {
      onAdded: options.onAdded,
      props: shown,
    }),
    onDelete: options.onDelete,
    onRefresh: options.onRefresh,
    props: {
      group: shown.value,
      isPlaceholder: Placeholder.isPlaceholder(shown),
      isRefreshing,
      zone,
    },
  });
};

/**
 * The group drawn from its props: the hero, its images in a column, newest first, and the composition they share;
 * the stand-in inert and announced as loading, and the group held while it is fetched again only busy.
 */
const GroupPageShown = <Msg>(h: Html.H<Msg>, options: GroupPageShownOptions<Msg>) => {
  const { isWaiting, shown, state } = options.props;
  const isPlaceholder = Placeholder.isPlaceholder(shown);

  return LoadingRegion(h, {
    props: {
      isLoading: isPlaceholder,
      isWaiting,
      label: 'Loading the group',
    },
    view: [
      GroupPageHero(h, options),
      GroupPageImages(h, {
        onOpen: options.onOpen,
        props: {
          group: shown.value,
          state,
        },
      }),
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
export const GroupPageContent = <Msg>(h: Html.H<Msg>, options: GroupPageContentOptions<Msg>) => {
  const { content, state, zone } = options.props;

  return GROUP_PAGE_CONTENT.$match(content, {
    Failed: (failed) => {
      return PageInset(h, PAGE_INSET.full).children(
        PageFailure(h, {
          onRetry: options.onRetry,
          props: failed,
        }),
      );
    },
    Shown: (shown) => {
      return GroupPageShown(h, {
        ...options,
        props: {
          ...shown,
          state,
          zone,
        },
      });
    },
  });
};
