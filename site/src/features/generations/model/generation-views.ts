import { Schema, Struct } from 'effect';

import { Generation } from '@/features/generations/model/generation';
import { GenerationRefSchema, withWireRef } from '@/shared/model/identity';
import { ASSET_TYPE_AND_SIZE_FIELDS } from '@/shared/model/stored-asset';

/**
 * Whether a client should check a generation again, and after how many seconds; a client that should stop gets no
 * delay.
 */
export const PollingGuidanceSchema = Schema.Struct({
  continue_polling: Schema.Boolean,
  retry_after_seconds: Schema.optionalKey(Schema.Finite),
});

/**
 * A submitted generation as the model sees it: the stored generation without the exact prompt sent to BFL, which
 * stays private, and without the internal BFL polling URL.
 */
export const SubmittedGenerationSummarySchema = withWireRef(Schema.Struct(Struct.omit(Generation.fields, ['polling_url', 'submitted_prompt'])));

/**
 * The stored image of a finished generation: its size and type, and the Studio links that download it and open its
 * detail page.
 */
const StoredImageSchema = Schema.Struct({
  ...ASSET_TYPE_AND_SIZE_FIELDS,
  available: Schema.Boolean,
  download_url: Schema.String,
  view_url: Schema.String,
}).pipe(Schema.encodeKeys({ size: 'size_bytes' }));

/**
 * Fields describing a finished generation, where BFL served its image, and its stored image.
 */
const STORED_RESULT_FIELDS = {
  ...Struct.pick(Generation.fields, ['draftId', 'requestId', 'resolution', 'result_source_url']),
  result: StoredImageSchema,
  status: Schema.Literal('Ready'),
};

/**
 * A finished generation and its stored image, the shape clients use to fetch the result.
 */
export const StoredResultSchema = withWireRef(Schema.Struct(STORED_RESULT_FIELDS));

/**
 * A generation that is still in progress or failed, with BFL's latest progress and messages.
 */
const PendingPollSchema = withWireRef(
  Schema.Struct({
    ...Struct.pick(Generation.fields, ['draftId', 'error', 'message', 'progress', 'requestId', 'status']),
    polling: PollingGuidanceSchema,
  }),
);

/**
 * The outcome of polling a generation: its stored result once ready, otherwise its progress, each with
 * guidance on whether to poll again.
 */
export const PollOutcomeSchema = Schema.Union([withWireRef(Schema.Struct({ ...STORED_RESULT_FIELDS, polling: PollingGuidanceSchema })), PendingPollSchema]);

/**
 * The tombstone answer of a deleted individual generation.
 */
export const GenerationDeletionSchema = withWireRef(
  Schema.Struct({
    ...GenerationRefSchema.fields,
    deleted: Schema.Literal(true),
    status: Schema.Literal('Deleted'),
  }),
);
