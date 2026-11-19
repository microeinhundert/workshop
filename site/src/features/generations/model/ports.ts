import { Context, type Duration, type Option, type Redacted } from 'effect';

import type { Resolution } from '@/features/drafts/model/composition-settings';
import type { GenerationRecord } from '@/features/generations/model/generation-record';
import type { ProviderObservation, ProviderSubmission } from '@/features/generations/model/generation-status';
import type { SaveOutcome } from '@/features/generations/model/save-outcome';
import type { GenerationRef } from '@/shared/model/identity';
import type { ImageBytes, ImageReference } from '@/shared/model/images';
import type { Operation, Page, StoredAsset } from '@/shared/model/ports';

export interface GenerationRepository {
  readonly claim: (value: GenerationRecord) => Operation<boolean>;
  readonly get: (ref: GenerationRef) => Operation<Option.Option<GenerationRecord>>;
  readonly list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly save: (value: GenerationRecord) => Operation<SaveOutcome>;
}

/**
 * The signed-in user's generation repository. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Generations extends Context.Service<Generations, GenerationRepository>()('flux-person-compose-studio/features/generations/model/ports/Generations') {}

export type GenerationImages = Record<string, ImageReference & { readonly asset: StoredAsset }>;

export interface ImageGenerator {
  readonly download: (url: string | undefined) => Operation<ImageBytes>;
  readonly poll: (url: string, key: Redacted.Redacted, timeout?: Duration.Duration) => Operation<ProviderObservation>;
  readonly submit: (input: { readonly images: GenerationImages; readonly prompt: string; readonly resolution: Resolution }, key: Redacted.Redacted) => Operation<ProviderSubmission>;
}

export class Generator extends Context.Service<Generator, ImageGenerator>()('flux-person-compose-studio/features/generations/model/ports/Generator') {}
