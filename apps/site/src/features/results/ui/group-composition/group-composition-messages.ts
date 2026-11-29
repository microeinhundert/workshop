import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { GroupStateSchema } from '#src/features/generations/model/group-views.ts';

/**
 * What the composition is told: the user asked to load the details of its member again.
 */
export const GroupCompositionMessage = UiSchema.TaggedEnum({
  ClickedRetry: {},
});

/**
 * Props of the composition: the group whose composition it shows, and whether that is the page's stand-in.
 */
export const GroupCompositionProps = Schema.Struct({
  group: GroupStateSchema,
  isPlaceholder: Schema.Boolean,
});
