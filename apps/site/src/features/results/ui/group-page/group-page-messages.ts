import { UiSchema } from '@effect/ui';
import { MutationProgressSchema } from '@studio/ui/lib/mutation-progress.ts';
import { Schema } from 'effect';

import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * What the group's page is told: a query of the group wrote a result; an image was opened in the viewer at its
 * position, the viewer was moved to another one or asked to close, the image the address names left the group for the
 * one that took its place, or none, a deletion in the viewer emptied the group, and the saved group was found
 * generating; the user asked to refresh the status, the addition submitted every image, and the user asked to delete
 * the group, kept it or confirmed its deletion, which ended.
 */
export const GroupPageMessage = UiSchema.TaggedEnum({
  AddedImages: {},
  ChangedGroup: {},
  ClickedConfirmDeleteGroup: {},
  ClickedDeleteGroup: {},
  ClickedKeepGroup: {},
  ClickedRefresh: {},
  EmptiedGroup: {},
  FailedDeleteGroup: {
    message: Schema.String,
  },
  FoundGroupGenerating: {},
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
  SucceededDeleteGroup: {},
});

/**
 * The tag of the Studio failure a lookup of the group ended with, or none when it failed without one, as when its
 * request failed or it hit a defect.
 */
export const LookupFailureSchema = Schema.UndefinedOr(Schema.Literals(StudioFailureSchema.discriminants));

/**
 * What the group's page asks of the page that holds its address: to name the image the viewer shows (`?image=`), or
 * none once the viewer closes, and to leave for the groups once the group is gone; and what it tells it: that the group
 * could not be loaded, with the failure, so the page that holds it answers with its status.
 */
export const GroupPageEvents = UiSchema.TaggedEnum({
  FailedLookupGroup: {
    failure: LookupFailureSchema,
  },
  RequestedGroups: {},
  RequestedImage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
});

/**
 * Props of the group's page: the group its URL addresses, and the image its address opens in the viewer, if any.
 */
export const GroupPageProps = Schema.Struct({
  address: GenerationRefSchema,
  image: Schema.optionalKey(ImageKeySchema),
});

/**
 * The group page's UI state: whether it follows the group's progress, which it does after a refresh or an addition
 * and once the browser found the saved group generating; the position the viewer last showed an image at, never a
 * copy of it, since the address names the image; and whether the delete dialog is open, with the progress of the deletion.
 */
export const GroupPageModel = Schema.Struct({
  deletionProgress: MutationProgressSchema,
  isDeleting: Schema.Boolean,
  isFollowing: Schema.Boolean,
  shownAt: Schema.Option(Schema.Int),
});
