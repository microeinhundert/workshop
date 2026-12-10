import { UiSchema } from '@effect/ui';
import { MutationProgressSchema } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { type DateTime, Schema } from 'effect';

import { OpenerTileSchema } from '#src/features/results/model/viewer-place.ts';
import { ViewerZoneSchema } from '#src/shared/client/viewer-zone.ts';
import { type ImageKey, ImageKeySchema } from '#src/shared/model/image-key.ts';
import { LookupFailureSchema } from '#src/shared/model/lookup-failure.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * What the group's page is told: a query of the group wrote a result; an image was opened in the viewer at its
 * position, the viewer was moved to another one or asked to close, the image the address names left the group for the
 * one that took its place, or none, the viewer deleted an image, emptying the group or not, the saved group was found
 * generating, and the browser told the viewer's time zone; the user asked to refresh the status or to try again after
 * the group failed to load, the addition submitted every image, and the user asked to delete the group, kept it or
 * confirmed its deletion, which ended.
 */
export const GroupPageMessage = UiSchema.TaggedEnum({
  AddedImages: {},
  ChangedGroup: {},
  ClickedConfirmDeleteGroup: {},
  ClickedDeleteGroup: {},
  ClickedRefresh: {},
  ClickedRetry: {},
  ClosedViewer: {},
  DeletedImageViewer: {
    emptiedGroup: Schema.Boolean,
  },
  FailedDeleteGroup: {
    message: Schema.String,
  },
  FoundGroupGenerating: {},
  KeptGroup: {},
  OpenedImage: {
    index: Schema.Int,
  },
  ReplacedImage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedCloseViewer: {},
  ResolvedZone: {
    zone: Schema.TimeZone,
  },
  ShowedViewer: {
    index: Schema.Int,
  },
  SucceededDeleteGroup: {},
});

/**
 * What the group's page asks of the page that holds it: to leave for the groups once the group is gone; and what it
 * tells it: that the group could not be loaded, with the failure, so the page that holds it answers with its status.
 */
export const GroupPageEvents = UiSchema.TaggedEnum({
  FailedLookup: {
    failure: LookupFailureSchema,
  },
  RequestedGroups: {},
});

/**
 * The route of the group's page: a group by its generation address, with the image its viewer shows, if one is open,
 * in its search.
 */
export const GroupPageRoute = StudioRoute.subset(['Group']);

/**
 * Props of the group's page: its whole route, whose params address the group and whose search names the image its
 * viewer shows, if any, which the page writes itself with `Router.patchSearch` (`namedImage`), so the address is the
 * only copy of it.
 */
export const GroupPageProps = Schema.Struct({
  route: GroupPageRoute,
});

/**
 * The group page's UI state: whether it follows the group's progress, which it does after a refresh or an addition and
 * once the browser found the saved group generating; the position the viewer last showed an image at, never a copy of
 * it, since the address names the image; the tile that opened the viewer (`opener`, with whether the viewer is
 * closing), which the grid keeps drawn until the viewer's close has played out so its close gives focus back to that
 * tile, with how many times the viewer opened, moved to another image or was asked to close (`opening`), which makes
 * each of them a new request to keep that tile in range; whether the delete dialog is open, with the progress of the
 * deletion, and the viewer's time zone (`zone`), which the hero's day is told in once the browser knows it.
 */
export const GroupPageModel = Schema.Struct({
  deletionProgress: MutationProgressSchema,
  isDeleting: Schema.Boolean,
  isFollowing: Schema.Boolean,
  opener: Schema.Option(OpenerTileSchema),
  opening: Schema.Int,
  shownAt: Schema.Option(Schema.Int),
  zone: ViewerZoneSchema,
});

/**
 * The request that the address name the image that took the place of the one it names.
 */
export const replacedWith = (image: ImageKey | undefined) => {
  return GroupPageMessage.ReplacedImage({
    image,
  });
};

/**
 * The page's message for the viewer's time zone, as the browser told it.
 */
export const resolvedZone = (zone: DateTime.TimeZone) => {
  return GroupPageMessage.ResolvedZone({
    zone,
  });
};

/**
 * The page's message for the image of the grid at the given position.
 */
export const openedAt = (index: number) => {
  return GroupPageMessage.OpenedImage({
    index,
  });
};
