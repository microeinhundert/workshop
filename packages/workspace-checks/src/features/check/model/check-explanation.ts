import { Schema } from 'effect';

import { ViolationSchema } from '#src/features/check/model/check.ts';
import { ConfiguredEntrySchema } from '#src/features/config/model/configured-entry.ts';

/**
 * One Check as `workspace-checks explain` shows it: its entry after `extend`, what it found and how long it took.
 */
export const ExplainedCheckSchema = Schema.Struct({
  ...ConfiguredEntrySchema.fields,
  millis: Schema.Finite.annotate({
    description: 'How long the Check took, in milliseconds, the reading of the repository it shares with the others left out.',
  }),
  violations: Schema.Array(ViolationSchema).annotate({
    description: 'Every Violation the Check found, recorded in the baseline or not.',
  }),
});

/**
 * One Check as `workspace-checks explain` shows it.
 */
export type ExplainedCheck = typeof ExplainedCheckSchema.Type;
