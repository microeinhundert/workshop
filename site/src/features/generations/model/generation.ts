import { type DateTime, Option, Predicate, Result, Schema, String, Struct } from 'effect';

import { type GenerationInput, GenerationInputSchema } from '@/features/drafts/model/generation-input';
import { referenceImagesOf } from '@/features/drafts/model/reference-images';
import { ResolutionSchema } from '@/features/drafts/model/resolution';
import { GenerationStatusSchema, isGenerationReady } from '@/features/generations/model/generation-status';
import type { ProviderObservation, ProviderSubmission } from '@/features/generations/model/provider-outcome';
import { replaceFields } from '@/shared/lib/schema-fields';
import { textOr } from '@/shared/lib/text';
import { GenerationNotReadyError } from '@/shared/model/domain-errors';
import { type GenerationRef, GenerationRefSchema, IdentifierSchema } from '@/shared/model/identity';
import type { PromptDetails } from '@/shared/model/prompt-details';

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
 * Position of a generation inside an explicitly requested group: the group's request id and the member's one-based
 * index.
 */
const BATCH_MEMBERSHIP_FIELDS = { batch_id: IdentifierSchema, batch_index: Schema.Int };

/**
 * Position of a generation inside an explicitly requested group.
 */
export type BatchMembership = Schema.Struct.Type<typeof BATCH_MEMBERSHIP_FIELDS>;

/**
 * The provider's error value, preferring the top-level error over the nested details error.
 */
const rawError = (result: ProviderObservation) => {
  if (Predicate.isTruthy(result.error)) {
    return result.error;
  }

  return result.details?.error;
};

/**
 * The provider error as stored text, truncated to a safe length, or `null` when BFL reported none.
 */
const observedError = (result: ProviderObservation) => {
  return Option.liftPredicate(rawError(result), Predicate.isString).pipe(Option.map(String.takeLeft(MAX_ERROR_LENGTH)), Option.getOrNull);
};

/**
 * Options for starting a new individual generation record.
 */
interface GenerationStart {
  readonly group?: BatchMembership | undefined;
  readonly input: GenerationInput;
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
    return Result.fail(GenerationNotReadyError.make({ message }));
  }

  return Result.void;
};

/**
 * One individual generation: its saved input, provider progress and stored result, with the state
 * transitions the application may apply to it. Every transition returns a new generation.
 */
export class Generation extends Schema.Class<Generation, { readonly brand: unique symbol }>('Generation')({
  ...Struct.map(BATCH_MEMBERSHIP_FIELDS, Schema.optional),
  bfl_id: Schema.optional(Schema.String),
  cost: Schema.optional(Schema.Unknown),
  created: Schema.DateTimeUtcFromString,
  deleted_at: Schema.optional(Schema.DateTimeUtcFromString),
  draft_id: IdentifierSchema,
  error: Schema.optional(Schema.NullOr(Schema.String)),
  id: IdentifierSchema,
  input: Schema.optional(GenerationInputSchema),
  message: Schema.optional(Schema.String),
  polling_url: Schema.optional(Schema.String),
  progress: Schema.optional(Schema.Unknown),
  resolution: ResolutionSchema,
  result_source_url: Schema.optional(Schema.String),
  status: GenerationStatusSchema,
  submitted_prompt: Schema.optional(Schema.String),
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
    return GenerationRefSchema.make({ draftId: this.draft_id, requestId: this.id });
  }

  /**
   * The reference images this generation was submitted with; a tombstone has none.
   */
  get referenceImages() {
    return referenceImagesOf(this.input ?? { references: [] });
  }

  /**
   * Creates the record for a generation about to be submitted.
   */
  static start({ group, input, now, ref, submittedPrompt }: GenerationStart) {
    return Generation.make({
      ...group,
      created: now,
      draft_id: ref.draftId,
      id: ref.requestId,
      input,
      resolution: input.resolution,
      status: 'Submitting',
      submitted_prompt: submittedPrompt,
    });
  }

  /**
   * The tombstone of this generation: identity, creation, resolution and group membership remain, so it stays
   * deleted even if a late poll tries to save it, while its prompt, input and provider details are purged.
   */
  delete(now: DateTime.Utc) {
    if (this.isDeleted) {
      return this;
    }

    const { batch_id: batchId, batch_index: batchIndex, created, draft_id: draftId, id, resolution } = this;

    return Generation.make({ batch_id: batchId, batch_index: batchIndex, created, deleted_at: now, draft_id: draftId, id, resolution, status: 'Deleted' });
  }

  /**
   * Records the BFL URL the result was downloaded from after it was stored.
   */
  downloaded(sourceUrl: string) {
    return replaceFields(Generation, this, { result_source_url: sourceUrl });
  }

  /**
   * The card data the gallery shows for this generation.
   */
  gallerySummary() {
    return {
      created: this.created,
      draft_id: this.draft_id,
      prompt: this.input?.prompt ?? '',
      request_id: this.id,
      resolution: this.resolution,
      status: this.status,
    };
  }

  /**
   * Applies a provider status observation: its status, progress and any error message.
   */
  observe(result: ProviderObservation) {
    return replaceFields(Generation, this, { error: observedError(result), progress: result.progress ?? null, status: result.status });
  }

  /**
   * The exact prompt sent to BFL; only a tombstone has none.
   */
  promptDetails(): PromptDetails {
    return Option.match(Option.fromUndefinedOr(this.submitted_prompt), {
      onNone: (): PromptDetails => {
        return { source: 'unavailable', text: '' };
      },
      onSome: (text): PromptDetails => {
        return { source: 'submitted', text };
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
        return GenerationNotReadyError.make({ message });
      });
    });
  }

  /**
   * Records BFL's answer to the submission: its polling URL and cost, or the rejection message.
   */
  submitted(result: ProviderSubmission) {
    return replaceFields(Generation, this, result);
  }

  /**
   * The history entry the draft view shows for this generation.
   */
  summary() {
    return {
      boxes: this.input?.boxes ?? null,
      created: this.created,
      draft_id: this.draft_id,
      parent: this.input?.parent ?? null,
      prompt: textOr(this.input?.prompt, null),
      request_id: this.id,
      resolution: this.resolution,
      status: this.status,
    };
  }

  /**
   * Marks the submission outcome as unknown after a failure, so nobody pays for a duplicate by resubmitting.
   */
  uncertain() {
    return replaceFields(Generation, this, { message: UNCERTAIN_SUBMISSION, status: 'Unknown' });
  }
}
