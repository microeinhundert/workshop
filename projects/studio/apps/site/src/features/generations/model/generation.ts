import { Array, type DateTime, Effect, Option, Result, Schema, SchemaGetter, String, Struct } from 'effect';

import { type GenerationInput, GenerationInputSchema } from '#src/features/drafts/model/generation-input.ts';
import { referenceImagesOf } from '#src/features/drafts/model/reference-images.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import type { SubmittedLayoutRow } from '#src/features/drafts/model/submitted-layout-row.ts';
import { generationDeleted } from '#src/features/generations/model/generation-deleted.ts';
import { GenerationStatusSchema, isGenerationReady, standingStatus } from '#src/features/generations/model/generation-status.ts';
import { type GroupMembership, GroupOriginSchema } from '#src/features/generations/model/group-membership.ts';
import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';
import { BflJobIdSchema, BflPollingUrlSchema, type ProviderObservation, type ProviderSubmission, reportedError } from '#src/features/generations/model/provider-outcome.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import { GENERATION_REF_KEYS, type GenerationRef, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { GenerationNotReadyError } from '#src/shared/model/studio-failures.ts';

/**
 * Longest provider error message kept on a record, so a verbose BFL failure cannot bloat stored jobs.
 */
const MAX_ERROR_LENGTH = 2000;

/**
 * Message stored when a submission failed in a way that leaves its outcome unknown, warning against a paid
 * resubmission.
 */
const UNCERTAIN_SUBMISSION = 'Submission outcome is uncertain. Do not submit again; check your BFL dashboard.';

/**
 * Message stored when a submission failed before its request reached BFL, so nothing was paid for and the draft may
 * submit again.
 */
const NOT_SENT_SUBMISSION = 'Nothing was sent to BFL; submit again.';

/**
 * Message stored when a finished result could not be fetched before its delivery expired: the image is lost, BFL
 * charges nothing more for the attempt and the draft may submit again.
 */
const RESULT_EXPIRED = 'The result expired before it could be saved; nothing more will be charged for this attempt. Submit again to get a new image.';

/**
 * When the generation was marked a favorite. Its `favorited_at` column is the one place it is stored: the repository
 * reads it into the record, and encoding a record never writes it, so saving a record can neither set, keep nor clear
 * a favorite.
 */
const FavoritedAtFromColumn = Schema.optionalKey(Schema.DateTimeUtcFromString).pipe(
  Schema.decodeTo(Schema.optionalKey(Schema.DateTimeUtc), {
    decode: SchemaGetter.passthrough(),
    encode: SchemaGetter.omit(),
  }),
);

/**
 * The request id of the group the generation belongs to. Its `group_id` column is the one place it is stored, since a
 * repeat moves a generation that was alone into a new group: the repeat sets the column, the repository reads it into
 * the record, and encoding a record never writes it, so saving a record can neither set nor clear a membership.
 */
const GroupIdFromColumn = Schema.optionalKey(RequestIdSchema).pipe(
  Schema.decodeTo(Schema.optionalKey(RequestIdSchema), {
    decode: SchemaGetter.passthrough(),
    encode: SchemaGetter.omit(),
  }),
);

/**
 * The provider error as stored text, truncated to a safe length, if BFL reported one.
 */
const observedError = (result: ProviderObservation) => {
  return Option.map(reportedError(result), String.takeLeft(MAX_ERROR_LENGTH));
};

/**
 * Options for starting a new individual generation record.
 */
interface GenerationStart {
  readonly input: GenerationInput;
  readonly membership: GroupMembership | undefined;
  readonly now: DateTime.Utc;
  readonly ref: GenerationRef;
  readonly submittedPrompt: string;
}

/**
 * Fails with the given message unless the generation has finished, guarding operations that need a stored
 * result such as follow-up edits and previews.
 */
const requireGenerationReady = (ready: boolean, message: string): Result.Result<void, GenerationNotReadyError> => {
  if (!ready) {
    return Result.fail(
      GenerationNotReadyError.make({
        message,
      }),
    );
  }

  return Result.void;
};

/**
 * What the tombstone of a generation keeps: its identity, creation, resolution and group membership.
 */
const tombstoneFields = (generation: Generation) => {
  return Struct.pick(generation, ['created', 'draftId', 'groupId', 'origin', 'repeatOf', 'requestId', 'resolution']);
};

/**
 * One individual generation: its saved input, provider progress and stored result, with the state
 * transitions the application may apply to it. Every transition returns a new generation.
 */
export class Generation extends Schema.Class<
  Generation,
  {
    readonly brand: unique symbol;
  }
>('Generation')({
  ...GenerationRefSchema.fields,
  bflId: Schema.optionalKey(BflJobIdSchema),
  cost: Schema.OptionFromOptionalKey(Schema.Unknown).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  created: Schema.DateTimeUtcFromString,
  deletedAt: Schema.optionalKey(Schema.DateTimeUtcFromString),
  error: Schema.OptionFromOptionalKey(Schema.String).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  favoritedAt: FavoritedAtFromColumn,
  groupId: GroupIdFromColumn,
  input: Schema.optionalKey(GenerationInputSchema),
  message: Schema.optionalKey(Schema.String),
  origin: Schema.optionalKey(GroupOriginSchema),
  pollingUrl: Schema.optionalKey(BflPollingUrlSchema),
  progress: Schema.OptionFromOptionalKey(Schema.Unknown).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  repeatOf: Schema.optionalKey(RequestIdSchema),
  resolution: ResolutionSchema,
  resultSourceUrl: Schema.optionalKey(Schema.String),
  status: GenerationStatusSchema,
  submittedPrompt: Schema.optionalKey(Schema.String),
}) {
  /**
   * Whether the generation was deleted and only a tombstone remains.
   */
  get isDeleted() {
    return this.status === 'Deleted';
  }

  /**
   * Whether BFL finished the image and its result was stored.
   */
  get isReady() {
    return isGenerationReady(this.status);
  }

  /**
   * The draft and request identity of this generation.
   */
  get ref() {
    return Struct.pick(this, GENERATION_REF_KEYS);
  }

  /**
   * The reference images this generation was submitted with; a tombstone has none.
   */
  get referenceImages() {
    return referenceImagesOf(
      this.input ?? {
        references: [],
      },
    );
  }

  /**
   * The layout rows the generation's request sent beside its prompt, without Studio's own face box; a tombstone has
   * none.
   */
  get submittedLayout(): readonly SubmittedLayoutRow[] {
    return Array.map(this.input?.boxes ?? [], Struct.omit(['faceBbox']));
  }

  /**
   * Creates the record for a generation about to be submitted.
   */
  static start({ input, membership, now, ref, submittedPrompt }: GenerationStart) {
    return Generation.make({
      ...membership,
      ...ref,
      created: now,
      input,
      resolution: input.resolution,
      status: 'Submitting',
      submittedPrompt,
    });
  }

  /**
   * The generation as it stands at a time: one still `Submitting` after the longest a submission takes lost its
   * outcome, so it is uncertain (`standingStatus`).
   */
  abandoned(now: DateTime.Utc) {
    if (standingStatus(this, now) === this.status) {
      return this;
    }

    return this.uncertain();
  }

  /**
   * The tombstone of this generation: identity, creation, resolution and group membership remain, so it stays
   * deleted even if a late poll tries to save it, while its prompt, input and provider details are purged.
   */
  delete(now: DateTime.Utc) {
    if (this.isDeleted) {
      return this;
    }

    return Generation.make({
      ...tombstoneFields(this),
      deletedAt: now,
      status: 'Deleted',
    });
  }

  /**
   * Records the BFL URL the result was downloaded from after it was stored.
   */
  downloaded(sourceUrl: string) {
    return replaceFields(Generation, this, {
      resultSourceUrl: sourceUrl,
    });
  }

  /**
   * Records that the finished result could not be fetched before its delivery expired: the generation ends as
   * rejected with a message saying so, which releases the draft for another request.
   */
  expired() {
    return replaceFields(Generation, this, {
      error: Option.some(RESULT_EXPIRED),
      message: RESULT_EXPIRED,
      status: 'Rejected',
    });
  }

  /**
   * Marks the submission as rejected after a failure before its request reached BFL: no paid work began, so the draft
   * is released for another request.
   */
  notSent() {
    return replaceFields(Generation, this, {
      error: Option.some(NOT_SENT_SUBMISSION),
      message: NOT_SENT_SUBMISSION,
      status: 'Rejected',
    });
  }

  /**
   * Applies a provider status observation: its status, progress and any error message.
   */
  observe(result: ProviderObservation) {
    return replaceFields(Generation, this, {
      error: observedError(result),
      progress: result.progress,
      status: result.status,
    });
  }

  /**
   * The exact prompt sent to BFL; only a tombstone has none.
   */
  promptDetails(): PromptDetails {
    return Option.match(Option.fromUndefinedOr(this.submittedPrompt), {
      onNone: (): PromptDetails => {
        return {
          source: 'unavailable',
          text: '',
        };
      },
      onSome: (text): PromptDetails => {
        return {
          source: 'submitted',
          text,
        };
      },
    });
  }

  /**
   * Fails with a not-ready error unless the result is stored.
   */
  requireReady(message = 'The result is not ready; poll the existing job first') {
    return requireGenerationReady(this.isReady, message);
  }

  /**
   * The saved input of a finished generation, failing with a not-ready error until the result is stored.
   */
  requireReadyInput(message: string) {
    return Result.gen(this, function* () {
      yield* this.requireReady(message);

      return yield* Result.fromNullishOr(this.input, () => {
        return GenerationNotReadyError.make({
          message,
        });
      });
    });
  }

  /**
   * The saved input a repeat submits again; a tombstone has none, so a deleted generation cannot be repeated.
   */
  requireRepeatInput() {
    return Result.fromNullishOr(this.input, () => {
      return generationDeleted();
    });
  }

  /**
   * Records BFL's answer to the submission: its polling URL and cost, or the rejection message.
   */
  submitted(result: ProviderSubmission) {
    return replaceFields(Generation, this, result);
  }

  /**
   * Marks the submission outcome as unknown after a failure, so nobody pays for a duplicate by resubmitting.
   */
  uncertain() {
    return replaceFields(Generation, this, {
      error: Option.some(UNCERTAIN_SUBMISSION),
      message: UNCERTAIN_SUBMISSION,
      status: 'Unknown',
    });
  }
}
