import { Effect, Option, Predicate, Schema } from 'effect';

/**
 * Statuses BFL reports for a submitted job.
 */
export const ProviderStatusSchema = Schema.Literals(['Pending', 'Reasoning', 'Generating', 'Ready', 'Error', 'Failed', 'Content Moderated', 'Request Moderated', 'Task not found']);

/**
 * The id BFL gave a submitted job.
 */
export const BflJobIdSchema = Schema.String.pipe(Schema.brand('BflJobId'));

/**
 * The id BFL gave a submitted job.
 */
export type BflJobId = typeof BflJobIdSchema.Type;

/**
 * The URL a submitted job's status is polled at, as BFL reported it. The brand marks where the URL came from, not that
 * it was checked: the BFL adapter's `requirePollingUrl` checks it is an HTTPS URL on a BFL host without embedded
 * credentials before every request that carries the API key, including for a URL read back from storage.
 */
export const BflPollingUrlSchema = Schema.String.pipe(Schema.brand('BflPollingUrl'));

/**
 * The URL BFL polls a submitted job's status at, as the BFL adapter accepted it.
 */
export type BflPollingUrl = typeof BflPollingUrlSchema.Type;

/**
 * A value the provider may not have reported: none until it reports one.
 */
const ReportedValueSchema = Schema.Option(Schema.Unknown).pipe(Schema.withConstructorDefault(Effect.succeedNone));

/**
 * A submission the provider accepted: its job id, its cost when reported, the URL its status is polled at, and the
 * `Pending` status every accepted job starts in.
 */
export const AcceptedSubmissionSchema = Schema.Struct({
  bflId: BflJobIdSchema,
  cost: ReportedValueSchema,
  pollingUrl: BflPollingUrlSchema,
  status: Schema.tag('Pending'),
});

/**
 * A submission BFL rejected before any paid work started, with the reason shown to the user.
 */
export const RejectedSubmissionSchema = Schema.Struct({
  message: Schema.String,
  status: Schema.Literal('Rejected'),
});

/**
 * The outcome of a submission: BFL accepted it and returned its polling URL, or rejected it before any paid
 * work started.
 */
const ProviderSubmissionSchema = Schema.Union([AcceptedSubmissionSchema, RejectedSubmissionSchema]);

/**
 * The outcome of a submission: BFL accepted it or rejected it before any paid work started.
 */
export type ProviderSubmission = typeof ProviderSubmissionSchema.Type;

/**
 * The details the provider attaches to a failed job, which may carry its error.
 */
export const ProviderFailureDetailsSchema = Schema.Struct({
  error: Schema.optionalKey(Schema.Unknown),
});

/**
 * The provider's result of a finished job: the signed URL its image is delivered from.
 */
export const ProviderResultSchema = Schema.Struct({
  sample: Schema.optionalKey(Schema.String),
});

/**
 * The job status the provider reported, with its progress, failure details and result each none until reported.
 */
export const ProviderObservationSchema = Schema.Struct({
  details: Schema.Option(ProviderFailureDetailsSchema).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  error: Schema.optionalKey(Schema.Unknown),
  progress: ReportedValueSchema,
  result: Schema.Option(ProviderResultSchema).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  status: ProviderStatusSchema,
});

/**
 * The job status the provider reported.
 */
export type ProviderObservation = typeof ProviderObservationSchema.Type;

/**
 * The provider's error value, preferring the top-level error over the one in the failure details.
 */
export const reportedError = (observation: ProviderObservation) => {
  if (Predicate.isTruthy(observation.error)) {
    return Option.some(observation.error);
  }

  return Option.flatMapNullishOr(observation.details, (details) => {
    return details.error;
  });
};

/**
 * The URL the finished job's image is delivered from, when the provider reported one.
 */
export const deliveredSample = (observation: ProviderObservation) => {
  return Option.flatMapNullishOr(observation.result, (result) => {
    return result.sample;
  });
};
