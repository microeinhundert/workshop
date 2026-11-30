import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { SnapshotSearchNoticesSchema } from '#src/features/snapshots/model/snapshot-search-notices.ts';

/**
 * Props of the notices dialog: what the search says about itself, in its two groups.
 */
export const SnapshotNoticesDialogProps = Schema.Struct(SnapshotSearchNoticesSchema.fields);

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
  ClickedOpen: {},
  RequestedCloseNotices: {},
});
