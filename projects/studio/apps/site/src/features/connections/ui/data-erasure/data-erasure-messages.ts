import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ConfirmationSchema } from '#src/shared/model/confirmation.ts';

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
 * The erasure's UI state: where its dialog and the erasure it confirms stand.
 */
export const DataErasureModel = Schema.Struct({
  erasure: ConfirmationSchema,
});

/**
 * The erasure's Model, as {@link DataErasureModel} holds it.
 */
export type DataErasureModel = typeof DataErasureModel.Type;
