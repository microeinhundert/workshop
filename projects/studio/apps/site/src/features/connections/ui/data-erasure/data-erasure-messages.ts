import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { MutationProgressSchema } from '#src/shared/model/mutation-progress.ts';

/**
 * What the erasure is told: the user opened its dialog, kept their data, or confirmed; the erasure succeeded or failed.
 */
export const DataErasureMessage = UiSchema.TaggedEnum({
  ClickedConfirmErase: {},
  ClickedErase: {},
  FailedEraseAll: {
    message: Schema.String,
  },
  KeptData: {},
  SucceededEraseAll: {},
});

/**
 * What the erasure tells its page: everything was erased.
 */
export const DataErasureEvents = UiSchema.TaggedEnum({
  Erased: {},
});

/**
 * The erasure's UI state: whether its dialog is open and the progress of the erasure.
 */
export const DataErasureModel = Schema.Struct({
  isAsking: Schema.Boolean,
  progress: MutationProgressSchema,
});

/**
 * The erasure's Model, as {@link DataErasureModel} holds it.
 */
export type DataErasureModel = typeof DataErasureModel.Type;
