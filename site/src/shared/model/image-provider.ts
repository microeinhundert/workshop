import { Schema } from 'effect';

/**
 * Output resolutions the provider supports.
 */
export const RESOLUTIONS = ['768sq', '1k', '1.5k', '2k', '4k', 'match_input'] as const;

/**
 * An output resolution the provider supports.
 */
export const ResolutionSchema = Schema.Literals(RESOLUTIONS);

/**
 * An output resolution the provider supports.
 */
export type Resolution = typeof ResolutionSchema.Type;

/**
 * Statuses BFL reports for a submitted job.
 */
const ProviderStatusSchema = Schema.Literals(['Pending', 'Reasoning', 'Generating', 'Ready', 'Error', 'Failed', 'Content Moderated', 'Request Moderated', 'Task not found']);

/**
 * Lifecycle of a generation: the provider statuses plus the states Studio itself assigns while submitting,
 * after an uncertain or rejected submission and after deletion.
 */
export const GenerationStatusSchema = Schema.Literals([...ProviderStatusSchema.literals, 'Submitting', 'Unknown', 'Rejected', 'Deleted']);

/**
 * The outcome of a submission: BFL accepted it and returned its polling URL, or rejected it before any paid
 * work started.
 */
const ProviderSubmissionSchema = Schema.Union([
  Schema.Struct({ bfl_id: Schema.String, cost: Schema.Unknown, polling_url: Schema.String, status: Schema.Literal('Pending') }),
  Schema.Struct({ message: Schema.String, status: Schema.Literal('Rejected') }),
]);

/**
 * The outcome of a submission: BFL accepted it or rejected it before any paid work started.
 */
export type ProviderSubmission = typeof ProviderSubmissionSchema.Type;

/**
 * The image provider's response when polling a generation's status.
 */
export const ProviderObservationSchema = Schema.Struct({
  details: Schema.optional(Schema.Struct({ error: Schema.optional(Schema.Unknown) })),
  error: Schema.optional(Schema.Unknown),
  progress: Schema.optional(Schema.Unknown),
  result: Schema.optional(Schema.Struct({ sample: Schema.optional(Schema.String) })),
  status: ProviderStatusSchema,
});

/**
 * The image provider's response when polling a generation's status.
 */
export type ProviderObservation = typeof ProviderObservationSchema.Type;
