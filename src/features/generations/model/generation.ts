import { Predicate, Result } from 'effect';

import { ReplacementLayout } from '@/features/drafts/model/layout';
import { ReferenceImages } from '@/features/drafts/model/reference-images';
import { DEFAULT_RESOLUTION, requireResolution } from '@/features/drafts/model/resolution';
import { requireGenerationReady } from '@/features/generations/model/guards';
import { isPresentText, textOr } from '@/features/generations/model/text';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import { GenerationRef } from '@/shared/model/identity';
import type { GenerationInput, GenerationRecord, PromptDetails, ProviderObservation, ProviderSubmission } from '@/shared/model/types';

const MAX_ERROR_LENGTH = 2000;

const PENDING_STATUSES = new Set(['Pending', 'Reasoning', 'Generating']);

const UNCERTAIN_SUBMISSION = 'Submission outcome is uncertain. Do not submit again; check your BFL dashboard.';

interface BatchMembership {
  id: string;
  index: number;
}

const batchFields = (membership: BatchMembership | undefined) => {
  if (membership === undefined) {
    return {};
  }
  return { batch_id: membership.id, batch_index: membership.index };
};

const submittedPromptFields = (submittedPrompt: string | undefined) => {
  if (submittedPrompt === undefined) {
    return {};
  }
  return { submitted_prompt: submittedPrompt };
};

const rawError = (result: ProviderObservation) => {
  if (Predicate.isTruthy(result.error)) {
    return result.error;
  }
  return result.details?.error;
};

const observedError = (result: ProviderObservation) => {
  const error = rawError(result);
  if (typeof error !== 'string') {
    return null;
  }
  return error.slice(0, MAX_ERROR_LENGTH);
};

export class Generation {
  readonly isBulk = false;

  get deleted() {
    return this.#record.status === 'Deleted';
  }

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

  get pollingUrl() {
    return this.#record.polling_url;
  }

  get ready() {
    return this.#record.status === 'Ready';
  }

  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }

  get references() {
    return new ReferenceImages(this.#record.input ?? {});
  }

  get resolution() {
    return this.#record.resolution ?? this.#record.input?.resolution ?? DEFAULT_RESOLUTION;
  }

  get sourceUrl() {
    return this.#record.result_source_url;
  }

  #record: GenerationRecord;

  constructor(record: GenerationRecord) {
    this.#record = immutableSnapshot(record);
  }

  static start(ref: GenerationRef, input: GenerationInput, now: string, submittedPrompt?: string, bulk?: BatchMembership) {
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

  delete(now: string) {
    if (this.deleted) {
      return;
    }
    const { batch_id: batchId, batch_index: batchIndex } = this.#record;
    this.#record = immutableSnapshot({
      deleted_at: now,
      draft_id: this.#record.draft_id,
      id: this.#record.id,
      status: 'Deleted',
      ...(isPresentText(batchId) ? { batch_id: batchId, batch_index: batchIndex } : {}),
    });
  }

  downloaded(sourceUrl: string) {
    this.#record = immutableSnapshot({ ...this.#record, result_source_url: sourceUrl });
  }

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

  observe(result: ProviderObservation) {
    this.#record = immutableSnapshot({
      ...this.#record,
      error: observedError(result),
      progress: result.progress ?? null,
      status: result.status,
    });
  }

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

  requireReady(message = 'The result is not ready; poll the existing job first') {
    return requireGenerationReady(this.ready, message);
  }

  submitted(result: ProviderSubmission) {
    this.#record = immutableSnapshot({ ...this.#record, ...result });
  }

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

  toJSON() {
    return structuredClone(this.#record);
  }

  uncertain() {
    this.#record = immutableSnapshot({ ...this.#record, message: UNCERTAIN_SUBMISSION, status: 'Unknown' });
  }
}

/** Provider states that can progress without a new paid submission. */
export const isGenerationPending = (status: string | undefined) => {
  return PENDING_STATUSES.has(status ?? '');
};
