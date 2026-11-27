import { IDLE, MutationProgressSchema } from '@studio/ui/lib/mutation-progress.ts';
import { Option, Schema } from 'effect';

import { type ImageKey, ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { type GenerationRef, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the viewer holds of the actions of its images, as long as the page: the image the action state is about
 * (`subject`), and of it the favorite state last chosen until its save is issued, the failure of its last save,
 * whether its Details sheet is open, the repeat it submitted, the request ID of a repeat not yet accepted, which a
 * retry reuses, and how the repeat's submission goes; then whether the delete dialog is open, the generation it would
 * delete, kept after it closes so its copy holds while its close plays out, and how the deletion goes. An image other
 * than the subject starts from no state of its own, as each slide's actions did on the Remix page.
 */
export const LibraryViewerModel = Schema.Struct({
  choice: Schema.Option(Schema.Boolean),
  deletion: Schema.Option(GenerationRefSchema),
  deletionProgress: MutationProgressSchema,
  favoriteFailure: Schema.Option(Schema.String),
  isDeleting: Schema.Boolean,
  isDetailsOpen: Schema.Boolean,
  repeated: Schema.Option(GenerationRefSchema),
  requestId: Schema.Option(RequestIdSchema),
  subject: Schema.Option(ImageKeySchema),
  submission: MutationProgressSchema,
});

/**
 * The viewer's Model, as {@link LibraryViewerModel} reads it.
 */
export type LibraryViewerState = typeof LibraryViewerModel.Type;

/**
 * The action state of an image no action was taken on yet.
 */
export const FRESH_ACTIONS = {
  choice: Option.none<boolean>(),
  favoriteFailure: Option.none<string>(),
  isDetailsOpen: false,
  repeated: Option.none<GenerationRef>(),
  requestId: Option.none<typeof RequestIdSchema.Type>(),
  submission: IDLE,
} satisfies Partial<LibraryViewerState>;

/**
 * The Model with `image` the subject of its action state: unchanged when it already is, else with a fresh one.
 */
export const actionsOf = (model: LibraryViewerState, image: ImageKey): LibraryViewerState => {
  if (Option.contains(model.subject, image)) {
    return model;
  }

  return {
    ...model,
    ...FRESH_ACTIONS,
    subject: Option.some(image),
  };
};

/**
 * Whether the action state of the Model is about the image `image`, so a result about it still applies.
 */
export const isSubject = (model: LibraryViewerState, image: ImageKey) => {
  return Option.contains(model.subject, image);
};

/**
 * What the viewer saves for Back and forward: the action state without what only a running command or an open
 * surface held. A submission or a deletion in flight is not running after Back, so both read idle, and the request ID
 * of a repeat not yet accepted stays, so a retry still reuses it; the star's pending choice and failure go, and the
 * Details sheet and the delete dialog read closed, since the kit's `restore: false` covers their own state but not the
 * `open` the viewer passes them.
 */
export const restoredViewer = (model: LibraryViewerState): LibraryViewerState => {
  return {
    ...model,
    choice: Option.none(),
    deletionProgress: IDLE,
    favoriteFailure: Option.none(),
    isDeleting: false,
    isDetailsOpen: false,
    submission: IDLE,
  };
};
