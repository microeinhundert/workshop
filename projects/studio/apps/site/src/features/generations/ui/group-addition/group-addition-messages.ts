import { UiSchema } from '@effect/ui';
import { MutationProgressSchema } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Schema } from 'effect';

import { AdditionValidation } from '#src/features/generations/ui/group-addition/group-addition-state.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * An addition the group page is preparing in its dialog: the count field's validation state, and whether it was
 * submitted, after which the count stays as it is until the addition is accepted or abandoned.
 */
export const AdditionDraftSchema = Schema.Struct({
  form: AdditionValidation.State,
  isSubmitted: Schema.Boolean,
});

/**
 * An addition the group page is preparing, as {@link AdditionDraftSchema} holds it.
 */
export type AdditionDraft = typeof AdditionDraftSchema.Type;

/**
 * What the addition is told: the user pressed "Add images", asked to close the dialog, typed or stepped the count, left
 * its field and submitted the dialog's form; the request ID of the addition was minted, and a round of its submission
 * was accepted, with more images still to submit or not, or failed.
 */
export const GroupAdditionMessage = UiSchema.TaggedEnum({
  ClickedAddImages: {},
  CompletedMintRequestId: {
    requestId: RequestIdSchema,
  },
  EnteredCount: {
    entry: Schema.String,
  },
  FailedAddToGroup: {
    message: Schema.String,
  },
  LeftCount: {},
  RequestedCloseDialog: {},
  SteppedCount: {
    step: Schema.Literals([-1, 1]),
  },
  SubmittedAddition: {},
  SucceededAddToGroup: {
    submissionRemaining: Schema.Boolean,
  },
});

/**
 * What the addition tells its page: every image it asked for was submitted.
 */
export const GroupAdditionEvents = UiSchema.TaggedEnum({
  Added: {},
});

/**
 * The addition's UI state: whether its dialog is open, the addition it prepares, which the dialog keeps while its
 * close plays out, the progress of its submission and the request ID of the intent, minted once and reused by every
 * round and every retry, so an intent is paid once.
 */
export const GroupAdditionModel = Schema.Struct({
  draft: AdditionDraftSchema,
  isOpen: Schema.Boolean,
  progress: MutationProgressSchema,
  requestId: Schema.Option(RequestIdSchema),
});

/**
 * Props of the addition: the group it adds images to.
 */
export const GroupAdditionProps = Schema.Struct({
  group: GenerationRefSchema,
});

/**
 * The addition's Model, as {@link GroupAdditionModel} holds it.
 */
export type GroupAdditionModel = typeof GroupAdditionModel.Type;
