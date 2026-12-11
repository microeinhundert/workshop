import { Schema } from 'effect';

import { CheckIdSchema, ViolationSchema } from '#src/features/check/model/check.ts';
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

/**
 * What `workspace-checks explain` shows of a run: every Check that ran, and the configured entries that did not.
 */
export const ChecksExplanationSchema = Schema.Struct({
  checks: Schema.Array(ExplainedCheckSchema).annotate({
    description: 'Every Check that ran, in the order of its entries.',
  }),
  notRun: Schema.Array(CheckIdSchema).annotate({
    description: 'The ids of the configured entries that did not run, since `--check` left them out, in the order of the entries; none when every entry ran.',
  }),
});

/**
 * What `workspace-checks explain` shows of a run.
 */
export type ChecksExplanation = typeof ChecksExplanationSchema.Type;
