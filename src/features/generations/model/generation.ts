import { HashSet, Option, Predicate, Result, String } from 'effect';

import { ReplacementLayout } from '@/features/drafts/model/layout';
import { ReferenceImages } from '@/features/drafts/model/reference-images';
import { DEFAULT_RESOLUTION, requireResolution } from '@/features/drafts/model/resolution';
import { requireGenerationReady } from '@/features/generations/model/guards';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import { isPresentText, presentText, textOr } from '@/shared/lib/text';
import { GenerationRef } from '@/shared/model/identity';
import type { GenerationInput, GenerationRecord, PromptDetails, ProviderObservation, ProviderSubmission } from '@/shared/model/types';

/**
 * Longest provider error message kept on a record, so a verbose BFL failure cannot bloat stored jobs.
 */
const MAX_ERROR_LENGTH = 2000;

/**
 * Provider statuses that still progress on their own, without a new paid submission.
 */
const PENDING_STATUSES = HashSet.make('Pending', 'Reasoning', 'Generating');

/**
 * Message stored when a submission failed in a way that leaves its outcome unknown, warning against a paid
 * resubmission.
 */
const UNCERTAIN_SUBMISSION = 'Submission outcome is uncertain. Do not submit again; check your BFL dashboard.';

/**
 * Position of a generation inside an explicitly requested group.
 */
interface BatchMembership {
  id: string;
  index: number;
}

/**
 * Record fields that link a generation to its group; individual generations carry none.
 */
const batchFields = (membership: BatchMembership | undefined) => {
  return Option.match(Option.fromUndefinedOr(membership), {
    onNone: () => {
      return {};
    },
    onSome: (group) => {
      return { batch_id: group.id, batch_index: group.index };
    },
  });
};

/**
 * Record field holding the exact prompt sent to BFL, omitted when no prompt was submitted yet.
 */
const submittedPromptFields = (submittedPrompt: string | undefined) => {
  return Option.match(Option.fromUndefinedOr(submittedPrompt), {
    onNone: () => {
      return {};
    },
    onSome: (prompt) => {
      return { submitted_prompt: prompt };
    },
  });
};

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
 * The tombstone of a deleted generation: its identity, plus its group membership when it belonged to one.
 */
const tombstone = (record: GenerationRecord, now: string): GenerationRecord => {
  const identity = { deleted_at: now, draft_id: record.draft_id, id: record.id, status: 'Deleted' };

  return Option.match(presentText(record.batch_id), {
    onNone: () => {
      return identity;
    },
    onSome: (batchId) => {
      return { ...identity, batch_id: batchId, batch_index: record.batch_index };
    },
  });
};

/**
 * Options for starting a new individual generation record.
 */
export interface GenerationStart {
  bulk?: BatchMembership;
  input: GenerationInput;
  now: string;
  ref: GenerationRef;
  submittedPrompt?: string;
}

/**
 * One individual generation: its saved input, provider progress and stored result, with the state
 * transitions the application may apply to it.
 */
export class Generation {
  readonly isBulk = false;

  /**
   * A detached copy of the saved generation input with every optional field normalised, used to branch
   * follow-up drafts.
   */
  get inputSnapshot(): GenerationInput {
    const input = this.#record.input;

    return {
      ...structuredClone(input ?? {}),
      outfits: input?.outfits ?? [],
      parent: input?.parent ?? null,
      reference_mode: textOr(input?.reference_mode, null),
      resolution: this.resolution,
    };
  }

  /**
   * Whether the generation was deleted and only a tombstone remains.
   */
  get isDeleted() {
    return this.#record.status === 'Deleted';
  }

  /**
   * Whether BFL finished the image and its result was stored.
   */
  get isReady() {
    return this.#record.status === 'Ready';
  }

  /**
   * The BFL URL to poll for progress, present once the submission was accepted.
   */
  get pollingUrl() {
    return this.#record.polling_url;
  }

  /**
   * The draft and request identity of this generation.
   */
  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }

  /**
   * The reference images this generation was submitted with.
   */
  get references() {
    return new ReferenceImages(this.#record.input ?? {});
  }

  /**
   * The output resolution, falling back to the input's or the studio default for older records.
   */
  get resolution() {
    return this.#record.resolution ?? this.#record.input?.resolution ?? DEFAULT_RESOLUTION;
  }

  /**
   * The BFL delivery URL the stored result was downloaded from.
   */
  get sourceUrl() {
    return this.#record.result_source_url;
  }

  #record: GenerationRecord;

  /**
   * Wraps a stored record in an immutable snapshot so outside code cannot mutate it.
   */
  constructor(record: GenerationRecord) {
    this.#record = immutableSnapshot(record);
  }

  /**
   * Creates the record for a generation about to be submitted, validating its resolution first.
   */
  static start({ bulk, input, now, ref, submittedPrompt }: GenerationStart) {
    return Result.gen(function* () {
      const resolution = yield* requireResolution(input.resolution);

      return new Generation({
        draft_id: ref.draftId,
        id: ref.requestId,
        status: 'Submitting',
        ...batchFields(bulk),
        created: now,
        input,
        ...submittedPromptFields(submittedPrompt),
        aspect_ratio: 'auto',
        resolution,
      });
    });
  }

  /**
   * Replaces the record with a tombstone that keeps only identity and group membership, so the generation
   * stays deleted even if a late poll tries to save it.
   */
  delete(now: string) {
    if (this.isDeleted) {
      return;
    }

    this.#record = immutableSnapshot(tombstone(this.#record, now));
  }

  /**
   * Records the BFL URL the result was downloaded from after it was stored.
   */
  downloaded(sourceUrl: string) {
    this.#record = immutableSnapshot({ ...this.#record, result_source_url: sourceUrl });
  }

  /**
   * The card data the gallery shows for this generation.
   */
  gallerySummary() {
    const record = this.#record;

    return {
      created: textOr(record.created, null),
      draft_id: record.draft_id,
      prompt: record.input?.prompt ?? '',
      request_id: record.id,
      resolution: this.resolution,
      status: record.status,
    };
  }

  /**
   * Applies a provider status observation: its status, progress and any error message.
   */
  observe(result: ProviderObservation) {
    this.#record = immutableSnapshot({
      ...this.#record,
      error: observedError(result),
      progress: result.progress ?? null,
      status: result.status,
    });
  }

  /**
   * The best available prompt text: the submitted prompt, else one reconstructed from the saved layout, else
   * the saved caption.
   */
  promptDetails(): PromptDetails {
    const { input, submitted_prompt: submittedPrompt } = this.#record;

    if (isPresentText(submittedPrompt)) {
      return { source: 'submitted', text: submittedPrompt };
    }

    const caption = input?.prompt;

    if (!isPresentText(caption)) {
      return { source: 'unavailable', text: '' };
    }

    return Result.match(ReplacementLayout.make(input ?? {}), {
      onFailure: (): PromptDetails => {
        return { source: 'saved', text: caption };
      },
      onSuccess: (layout): PromptDetails => {
        return { source: 'reconstructed', text: layout.toPrompt() };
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
   * Records BFL's acceptance of the submission, including its polling URL and cost.
   */
  submitted(result: ProviderSubmission) {
    this.#record = immutableSnapshot({ ...this.#record, ...result });
  }

  /**
   * The history entry the draft view shows for this generation.
   */
  summary() {
    const record = this.#record;

    return {
      boxes: structuredClone(record.input?.boxes ?? null),
      created: record.created,
      parent: structuredClone(record.input?.parent ?? null),
      prompt: textOr(record.input?.prompt, null),
      request_id: record.id,
      resolution: this.resolution,
      status: record.status,
    };
  }

  /**
   * A detached copy of the stored record for persistence and responses.
   */
  toJSON() {
    return structuredClone(this.#record);
  }

  /**
   * Marks the submission outcome as unknown after a failure, so nobody pays for a duplicate by resubmitting.
   */
  uncertain() {
    this.#record = immutableSnapshot({ ...this.#record, message: UNCERTAIN_SUBMISSION, status: 'Unknown' });
  }
}

/**
 * Whether a provider status can still progress without a new paid submission.
 */
export const isGenerationPending = (status: string | undefined) => {
  return Option.exists(Option.fromUndefinedOr(status), (value) => {
    return HashSet.has(PENDING_STATUSES, value);
  });
};
