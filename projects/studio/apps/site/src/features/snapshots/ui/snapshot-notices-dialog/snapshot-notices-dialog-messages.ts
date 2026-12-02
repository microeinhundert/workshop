import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

/**
 * What the dialog holds of what the person did: whether it is open.
 */
export const SnapshotNoticesDialogModel = Schema.Struct({
  isOpen: Schema.Boolean,
});

/**
 * What happens in the dialog: the person opened it or closed it.
 */
export const SnapshotNoticesDialogMessage = UiSchema.TaggedEnum({
  RequestedCloseNotices: {},
  RequestedOpenNotices: {},
});
