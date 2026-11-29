import { UiSchema } from '@effect/ui';
import { MutationProgressSchema } from '@studio/ui/shared/model/mutation-progress.ts';
import { Schema } from 'effect';

import { AdditionDraftSchema } from '#src/features/generations/model/group-addition.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the addition is told: the user pressed "Add images", asked to close the dialog, typed or stepped the count and
 * confirmed it; the request ID of the addition was minted, and a round of its submission was accepted, with more
 * images still to submit or not, or failed.
 */
export const GroupAdditionMessage = UiSchema.TaggedEnum({
  ClickedAddImages: {},
  ClickedConfirmAddition: {},
  CompletedMintRequestId: {
    requestId: RequestIdSchema,
  },
  EnteredCount: {
    entry: Schema.String,
  },
  FailedAddToGroup: {
    message: Schema.String,
  },
  RequestedCloseDialog: {},
  SteppedCount: {
    step: Schema.Literals([-1, 1]),
  },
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
