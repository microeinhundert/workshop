import { Schema, Struct } from 'effect';

import { ResolutionSchema } from '@/features/drafts/model/composition-settings';
import { Generation } from '@/features/generations/model/generation';

/**
 * Whether a client should check a generation again, and after how many seconds.
 */
export const PollingGuidanceSchema = Schema.Struct({
  continue_polling: Schema.Boolean,
  retry_after_seconds: Schema.NullOr(Schema.Finite),
});

/**
 * A submitted generation as the submission tool answers it; the exact prompt sent to BFL stays private.
 */
const SubmittedGenerationSchema = Schema.Struct(Struct.omit(Generation.fields, ['submitted_prompt']));

/**
 * A submitted generation as the model sees it, without the internal BFL polling URL.
 */
export const SubmittedGenerationSummarySchema = SubmittedGenerationSchema.mapFields(Struct.omit(['polling_url']));

/**
 * The stored image of a finished generation: its size and type, where BFL served it, and the Studio links that
 * download it and open its detail page.
 */
const StoredImageSchema = Schema.Struct({
  available: Schema.Boolean,
  download_url: Schema.String,
  fetch_url: Schema.NullOr(Schema.String),
  mime: Schema.String,
  size_bytes: Schema.Int,
  view_url: Schema.String,
});

/**
 * Fields describing a finished generation and its stored image.
 */
const STORED_RESULT_FIELDS = {
  draft_id: Schema.String,
  id: Schema.String,
  resolution: ResolutionSchema,
  result: StoredImageSchema,
  status: Schema.Literal('Ready'),
};

/**
 * A finished generation and its stored image, the shape clients use to fetch the result.
 */
export const StoredResultSchema = Schema.Struct(STORED_RESULT_FIELDS);

/**
 * A generation that is still in progress or failed, with BFL's latest progress and messages.
 */
const PendingPollSchema = Schema.Struct({
  draft_id: Schema.String,
  error: Schema.NullOr(Schema.String),
  id: Schema.String,
  message: Schema.NullOr(Schema.String),
  polling: PollingGuidanceSchema,
  progress: Schema.Unknown,
  status: Schema.String,
});

/**
 * The outcome of polling a generation: its stored result once ready, otherwise its progress, each with
 * guidance on whether to poll again.
 */
export const PollOutcomeSchema = Schema.Union([Schema.Struct({ ...STORED_RESULT_FIELDS, polling: PollingGuidanceSchema }), PendingPollSchema]);

/**
 * The tombstone answer of a deleted individual generation.
 */
export const GenerationDeletionSchema = Schema.Struct({
  deleted: Schema.Literal(true),
  draft_id: Schema.String,
  request_id: Schema.String,
  status: Schema.Literal('Deleted'),
});
