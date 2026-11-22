import { Context, type DateTime, type Option } from 'effect';

import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { SaveOutcome } from '#src/features/generations/model/save-outcome.ts';
import type { GenerationRef, Identifier } from '#src/shared/model/identifiers.ts';
import type { Operation, Page } from '#src/shared/model/operation.ts';

/**
 * Port that stores the signed-in user's generation and group records: claims, reads, saves and lists them page by page,
 * marks live individual generations as favorites and keeps which group each generation belongs to. A favorite reads as
 * the record's `favoritedAt`; marking one answers its favorite time, unmarking whether the generation is live, and
 * both answer none or `false` for a deleted, unknown or group record. A deletion tombstone clears the favorite. A
 * membership reads as the record's `groupId`: a member claimed into its group names it from the start, and
 * `startGroup` moves a live generation that is alone into a new group, storing the group in the same atomic write and
 * answering the group the generation belongs to afterwards, none when it is deleted or unknown. `members` lists a
 * group's members in the order they were created.
 */
export interface GenerationRepository {
  readonly claim: (value: GenerationRecord) => Operation<boolean>;
  readonly favorite: (ref: GenerationRef, now: DateTime.Utc) => Operation<Option.Option<DateTime.Utc>>;
  readonly get: (ref: GenerationRef) => Operation<Option.Option<GenerationRecord>>;
  readonly list: (draft: string, cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly listAll: (cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly listFavorites: (cursor?: string) => Operation<Page<GenerationRecord>>;
  readonly members: (group: GenerationRef) => Operation<readonly Generation[]>;
  readonly save: (value: GenerationRecord) => Operation<SaveOutcome>;
  readonly startGroup: (original: GenerationRef, group: GenerationGroup) => Operation<Option.Option<Identifier>>;
  readonly unfavorite: (ref: GenerationRef) => Operation<boolean>;
}

/**
 * The signed-in user's generation repository. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Generations extends Context.Service<Generations, GenerationRepository>()('@studio/site/features/generations/model/generation-repository/Generations') {}
