import { Result } from 'effect';
import type {
  GenerationRecord,
  GenerationInput,
  ProviderSubmission,
  ProviderObservation,
  PromptDetails,
} from './types.ts';
import { DEFAULT_RESOLUTION, requireResolution } from './generation-settings.ts';
import { requireGenerationReady } from './guards.ts';
import { GenerationRef } from './identity.ts';
import { ReferenceImages } from './reference-images.ts';
import { immutableSnapshot } from '../shared/snapshot.ts';
import { ReplacementLayout } from './layout.ts';

export class Generation {
  #record: GenerationRecord;
  constructor(record: GenerationRecord) {
    this.#record = immutableSnapshot(record);
  }
  static start(
    ref: GenerationRef,
    input: GenerationInput,
    now: string,
    submittedPrompt?: string,
    bulk?: { id: string; index: number },
  ) {
    return requireResolution(input.resolution).pipe(
      Result.map(
        (resolution) =>
          new Generation({
            id: ref.requestId,
            draft_id: ref.draftId,
            status: 'Submitting',
            ...(bulk ? { batch_id: bulk.id, batch_index: bulk.index } : {}),
            created: now,
            input,
            ...(submittedPrompt !== undefined
              ? { submitted_prompt: submittedPrompt }
              : {}),
            resolution,
            aspect_ratio: 'auto',
          }),
      ),
    );
  }
  get isBulk(): false {
    return false;
  }
  get resolution() {
    return (
      this.#record.resolution ?? this.#record.input?.resolution ?? DEFAULT_RESOLUTION
    );
  }
  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }
  get deleted() {
    return this.#record.status === 'Deleted';
  }
  delete(now: string) {
    if (this.deleted) return;
    this.#record = immutableSnapshot({
      id: this.#record.id,
      draft_id: this.#record.draft_id,
      status: 'Deleted',
      deleted_at: now,
      ...(this.#record.batch_id
        ? { batch_id: this.#record.batch_id, batch_index: this.#record.batch_index }
        : {}),
    });
  }
  get ready() {
    return this.#record.status === 'Ready';
  }
  get pollingUrl() {
    return this.#record.polling_url;
  }
  get sourceUrl() {
    return this.#record.result_source_url;
  }
  get references() {
    return new ReferenceImages(this.#record.input || {});
  }
  requireReady(message = 'The result is not ready; poll the existing job first') {
    return requireGenerationReady(this.ready, message);
  }
  get inputSnapshot(): GenerationInput {
    return {
      ...structuredClone(this.#record.input || {}),
      resolution: this.resolution,
      parent: this.#record.input?.parent || null,
      outfits: this.#record.input?.outfits || [],
      reference_mode: this.#record.input?.reference_mode || null,
    };
  }
  submitted(result: ProviderSubmission) {
    this.#record = immutableSnapshot({ ...this.#record, ...result });
  }
  uncertain() {
    this.#record = immutableSnapshot({
      ...this.#record,
      status: 'Unknown',
      message:
        'Submission outcome is uncertain. Do not submit again; check your BFL dashboard.',
    });
  }
  observe(result: ProviderObservation) {
    const error = result.error || result.details?.error;
    this.#record = immutableSnapshot({
      ...this.#record,
      status: result.status,
      progress: result.progress ?? null,
      error: typeof error === 'string' ? error.slice(0, 2000) : null,
    });
  }
  downloaded(sourceUrl: string) {
    this.#record = immutableSnapshot({ ...this.#record, result_source_url: sourceUrl });
  }
  toJSON() {
    return structuredClone(this.#record);
  }
  promptDetails(): PromptDetails {
    if (
      typeof this.#record.submitted_prompt === 'string' &&
      this.#record.submitted_prompt.length
    )
      return { text: this.#record.submitted_prompt, source: 'submitted' };
    const input = this.#record.input;
    const caption = input?.prompt;
    if (typeof caption !== 'string' || !caption.length)
      return { text: '', source: 'unavailable' };
    return Result.match(ReplacementLayout.make(input || {}), {
      onSuccess: (layout): PromptDetails => ({
        text: layout.toPrompt(),
        source: 'reconstructed',
      }),
      onFailure: (): PromptDetails => ({ text: caption, source: 'saved' }),
    });
  }

  gallerySummary() {
    const record = this.#record;
    return {
      draft_id: record.draft_id,
      request_id: record.id,
      status: record.status,
      created: record.created || null,
      prompt: record.input?.prompt || '',
      resolution: this.resolution,
    };
  }
  summary() {
    const j = this.#record;
    return {
      request_id: j.id,
      status: j.status,
      created: j.created,
      parent: structuredClone(j.input?.parent || null),
      prompt: j.input?.prompt || null,
      boxes: structuredClone(j.input?.boxes || null),
      resolution: this.resolution,
    };
  }
}

/** Provider states that can progress without a new paid submission. */
export function isGenerationPending(status: string | undefined) {
  return ['Pending', 'Reasoning', 'Generating'].includes(status || '');
}
