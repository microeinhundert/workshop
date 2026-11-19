import { Effect, Schema } from 'effect';

/**
 * Statuses BFL reports for a submitted job.
 */
export const ProviderStatusSchema = Schema.Literals(['Pending', 'Reasoning', 'Generating', 'Ready', 'Error', 'Failed', 'Content Moderated', 'Request Moderated', 'Task not found']);

/**
 * A value BFL may report, leave out or report as `null`; both of the latter decode to none.
 */
const ReportedValueSchema = Schema.OptionFromOptionalNullOr(Schema.Unknown).pipe(Schema.withConstructorDefault(Effect.succeedNone));

/**
 * BFL's answer to an accepted submission, decoded straight into the pending submission: BFL's job `id` becomes
 * `bfl_id`, its cost is none when BFL reports none, and the `Pending` status is filled in, since BFL sends none.
 */
export const AcceptedSubmissionSchema = Schema.Struct({
  bfl_id: Schema.String,
  cost: ReportedValueSchema,
  polling_url: Schema.String,
  status: Schema.tagDefaultOmit('Pending'),
}).pipe(Schema.encodeKeys({ bfl_id: 'id' }));

/**
 * The outcome of a submission: BFL accepted it and returned its polling URL, or rejected it before any paid
 * work started.
 */
const ProviderSubmissionSchema = Schema.Union([AcceptedSubmissionSchema, Schema.Struct({ message: Schema.String, status: Schema.Literal('Rejected') })]);

/**
 * The outcome of a submission: BFL accepted it or rejected it before any paid work started.
 */
export type ProviderSubmission = typeof ProviderSubmissionSchema.Type;

/**
 * The image provider's response when polling a generation's status; progress BFL reports as `null` or leaves out
 * is none.
 */
export const ProviderObservationSchema = Schema.Struct({
  details: Schema.optional(Schema.Struct({ error: Schema.optional(Schema.Unknown) })),
  error: Schema.optional(Schema.Unknown),
  progress: ReportedValueSchema,
  result: Schema.optional(Schema.Struct({ sample: Schema.optional(Schema.String) })),
  status: ProviderStatusSchema,
});

/**
 * The image provider's response when polling a generation's status.
 */
export type ProviderObservation = typeof ProviderObservationSchema.Type;
