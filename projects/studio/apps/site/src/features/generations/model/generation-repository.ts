import { Context, type Option } from 'effect';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { ListedCard } from '#src/features/generations/model/listed-generations.ts';
import type { SaveOutcome } from '#src/features/generations/model/save-outcome.ts';
import type { DraftId, GenerationRef } from '#src/shared/model/identifiers.ts';
import type { LibraryStart } from '#src/shared/model/library-query.ts';
import type { ListingStart } from '#src/shared/model/listing-start.ts';
import type { Operation, Page } from '#src/shared/model/operation.ts';

/**
 * Port that stores the signed-in user's generation and group records: claims, reads and saves them, reports whether a
 * draft has a record that was not deleted, and lists cards page by page from where a page starts, newest first: the
 * listed ones across all drafts or within one draft, every live individual generation (group members included, group
 * records never), narrowed to the prompts that hold the words of a search, and every listed group. Reads and listings
 * answer records and cards as they stand at the time of the read (`standingStatus`). A save refuses to replace a
 * deletion tombstone with a live record and reports the tombstone. Favorites (`Favorites`) and group memberships
 * (`GroupMemberships`) are kept by their own ports.
 */
export interface GenerationRepository {
  readonly claim: (value: GenerationRecord) => Operation<boolean>;
  readonly get: (ref: GenerationRef) => Operation<Option.Option<GenerationRecord>>;
  readonly hasLive: (draftId: DraftId) => Operation<boolean>;
  readonly list: (draftId: DraftId, start: ListingStart) => Operation<Page<ListedCard>>;
  readonly listAll: (start: ListingStart) => Operation<Page<ListedCard>>;
  readonly listGroups: (start: ListingStart) => Operation<Page<ListedCard>>;
  readonly listImages: (start: LibraryStart) => Operation<Page<ListedCard>>;
  readonly save: (value: GenerationRecord) => Operation<SaveOutcome>;
  /**
   * Saves a record like `save`, but also refuses to replace a finished (`Ready`) record and reports it.
   */
  readonly saveUnfinished: (value: GenerationRecord) => Operation<SaveOutcome>;
}

/**
 * The signed-in user's generation repository. Request-scoped: each request provides the one bound to its own user, so
 * use cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Generations extends Context.Service<Generations, GenerationRepository>()('@microeinhundert/studio-site/features/generations/model/generation-repository/Generations') {}
