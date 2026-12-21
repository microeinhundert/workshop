import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { Sheet } from '#src/shared/model/sheet.ts';

/**
 * Host results and local edits update a single mounted view.
 */
export const Message = UiSchema.TaggedEnum({
  DisplayedNotice: {
    notice: Schema.String,
  },
  ReceivedSheet: {
    sheet: Sheet,
  },
  RequestedAction: {
    text: Schema.String,
  },
  RequestedCopy: {},
  SelectedMode: {
    mode: Schema.String,
  },
  ToggledLock: {
    checked: Schema.Boolean,
    name: Schema.String,
  },
  UpdatedNotes: {
    notes: Schema.String,
  },
});
