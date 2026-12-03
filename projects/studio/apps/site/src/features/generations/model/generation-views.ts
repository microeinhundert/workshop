import { Effect, Schema, Struct } from 'effect';

import { EditPurposeSchema } from '#src/features/drafts/model/correction.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { PollWaitSecondsSchema } from '#src/features/generations/model/poll-wait.ts';
import { addressedInput, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { SceneCreditSchema } from '#src/shared/model/scene-credit.ts';
import { ASSET_TYPE_AND_SIZE_FIELDS } from '#src/shared/model/stored-asset.ts';

/**
 * Whether a client should check a generation again, and after how many seconds; a client that should stop gets no
 * delay.
 */
export const PollingGuidanceSchema = Schema.Struct({
  continuePolling: Schema.Boolean,
  retryAfterSeconds: Schema.optionalKey(Schema.Finite),
});

/**
 * A submitted generation as the model sees it: the stored generation without the exact prompt sent to BFL, which
 * stays private, without the internal BFL polling URL, and without the favorite time, which only the Site's favorites
 * calls carry, but with the group it belongs to.
 */
export const SubmittedGenerationSummarySchema = Schema.Struct({
  ...Struct.omit(Generation.fields, ['favoritedAt', 'groupId', 'pollingUrl', 'submittedPrompt']),
  groupId: Schema.optionalKey(RequestIdSchema),
});

/**
 * A request to repeat a generation: the generation, and the request ID of its repeat, which repeating the request
 * reuses.
 */
export const RepeatRequestSchema = addressedInput({
  repeatRequestId: RequestIdSchema,
});

/**
 * A request to branch a fresh draft from a completed generation: the generation, the instruction the new draft
 * applies to it, and who asked for the edit, which a Walk through and verify version requires.
 */
export const EditRequestSchema = addressedInput({
  instruction: Schema.String,
  purpose: Schema.optionalKey(EditPurposeSchema),
});

/**
 * A request to check a generation: the generation, and how many seconds the check may wait for it to settle, none
 * unless the request names a wait.
 */
export const PollRequestSchema = addressedInput({
  waitSeconds: /* @__PURE__ */ PollWaitSecondsSchema.pipe(Schema.withDecodingDefaultKey(/* @__PURE__ */ Effect.succeed(0))),
});

/**
 * The stored image of a finished generation: its size and type, and the Studio links that download it and open its
 * detail page.
 */
const StoredImageSchema = Schema.Struct({
  ...ASSET_TYPE_AND_SIZE_FIELDS,
  available: Schema.Boolean,
  downloadUrl: Schema.String,
  viewUrl: Schema.String,
});

/**
 * Fields describing a finished generation, where BFL served its image, and its stored image.
 */
const STORED_RESULT_FIELDS = {
  ...Struct.pick(Generation.fields, ['draftId', 'requestId', 'resolution', 'resultSourceUrl']),
  result: StoredImageSchema,
  sceneCredit: Schema.optionalKey(SceneCreditSchema),
  status: Schema.Literal('Ready'),
};

/**
 * A finished generation and its stored image, the shape clients use to fetch the result.
 */
export const StoredResultSchema = Schema.Struct(STORED_RESULT_FIELDS);

/**
 * A generation that is still in progress or failed, with BFL's latest progress fraction (a number; any other payload
 * BFL attaches to a running job is left out) and messages.
 */
const PendingPollSchema = Schema.Struct({
  ...Struct.pick(Generation.fields, ['draftId', 'error', 'message', 'requestId', 'status']),
  polling: PollingGuidanceSchema,
  progress: Schema.OptionFromOptionalKey(Schema.Finite),
});

/**
 * The outcome of polling a generation: its stored result once ready, otherwise its progress, each with
 * guidance on whether to poll again.
 */
export const PollOutcomeSchema = Schema.Union([
  Schema.Struct({
    ...STORED_RESULT_FIELDS,
    polling: PollingGuidanceSchema,
  }),
  PendingPollSchema,
]);

/**
 * A finished generation and its stored image before the Studio links that download it and open its detail page.
 */
export type UnlinkedStoredResult = Omit<typeof StoredResultSchema.Type, 'result'> & {
  readonly result: Omit<typeof StoredImageSchema.Type, 'downloadUrl' | 'viewUrl'>;
};

/**
 * The outcome of polling a generation before the stored image of a ready generation is linked.
 */
export type UnlinkedPollOutcome =
  | typeof PendingPollSchema.Type
  | (UnlinkedStoredResult & {
      readonly polling: typeof PollingGuidanceSchema.Type;
    });

/**
 * The tombstone answer of a deleted individual generation, naming the group it emptied when it was its group's last
 * image and the group was deleted with it.
 */
export const GenerationDeletionSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  deleted: Schema.Literal(true),
  emptiedGroup: Schema.optionalKey(GenerationRefSchema),
  status: Schema.Literal('Deleted'),
});
