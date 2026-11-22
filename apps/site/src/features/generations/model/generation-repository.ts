import { Context, type DateTime, type Option } from 'effect';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { SaveOutcome } from '#src/features/generations/model/save-outcome.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Operation, Page } from '#src/shared/model/operation.ts';

/**
 * Port that stores the signed-in user's generation and group records: claims, reads, saves and lists them page by page,
 * and marks live individual generations as favorites. A favorite reads as the record's `favoritedAt`; marking one
 * answers its favorite time, unmarking whether the generation is live, and both answer none or `false` for a deleted,
 * unknown or group record. A deletion tombstone clears the favorite.
 */
export interface GenerationRepository {
  readonly claim: (value: GenerationRecord) => Operation<boolean>;
  readonly favorite: (ref: GenerationRef, now: DateTime.Utc) => Operation<Option.Option<DateTime.Utc>>;
  readonly get: (ref: GenerationRef) => Operation<Option.Option<GenerationRecord>>;
  readonly list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly listFavorites: (cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly save: (value: GenerationRecord) => Operation<SaveOutcome>;
  readonly unfavorite: (ref: GenerationRef) => Operation<boolean>;
}

/**
 * The signed-in user's generation repository. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Generations extends Context.Service<Generations, GenerationRepository>()('@studio/site/features/generations/model/generation-repository/Generations') {}
