import { Schema } from 'effect';

import { BaselineEntrySchema } from '#src/features/baseline/model/baseline.ts';
import { CheckIdSchema, ViolationSchema } from '#src/features/check/model/check.ts';

/**
 * What a run of the Checks found, and how it compares with the baseline.
 */
export const CheckReportSchema = Schema.Struct({
  newViolations: Schema.Array(ViolationSchema).annotate({
    description: 'The Violations the baseline does not record, which fail the run.',
  }),
  ran: Schema.Array(CheckIdSchema).annotate({
    description: 'The ids of the Checks that ran, in the order of their entries.',
  }),
  staleEntries: Schema.Array(BaselineEntrySchema).annotate({
    description: 'The entries of the baseline no Violation matches any more, which fail the run until the baseline drops them.',
  }),
  unsorted: Schema.Boolean.annotate({
    description: 'Whether the baseline records exactly the Violations found but in another order than `baseline sync` writes, which fails the run until a sync rewrites it.',
  }),
  violations: Schema.Array(ViolationSchema).annotate({
    description: 'Every Violation the Checks found, recorded or not, in the order of the Checks.',
  }),
});

/**
 * What a run of the Checks found, and how it compares with the baseline.
 */
export type CheckReport = typeof CheckReportSchema.Type;
