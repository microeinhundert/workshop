import { type DateTime, Effect, Predicate, Result } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import type { CompositionRepository } from '@/features/drafts/model/ports';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { NotFoundError, StorageConflictError } from '@/shared/model/errors';
import { requireIdentifier } from '@/shared/model/identity';

/**
 * Storage prefix under which every draft of a user is kept.
 */
const DRAFTS_PREFIX = 'drafts/';

/**
 * Most drafts returned by a listing.
 */
const LISTED_DRAFTS_LIMIT = 30;

/**
 * How often marking a draft as submitted retries after a concurrent write.
 */
const CONFLICT_RETRIES = 3;

/**
 * Storage path of a draft.
 */
const draftPath = (draftId: string) => {
  return `${DRAFTS_PREFIX}${draftId}`;
};

/**
 * Validates a draft id and returns its storage path, so untrusted ids cannot escape the
 * drafts prefix.
 */
const requireDraftPath = (id: string) => {
  return domain(() => {
    return Result.map(requireIdentifier(id), draftPath);
  });
};

/**
 * Fails with NotFoundError when the draft object is missing.
 */
const requireStoredDraft = <Stored>(stored: null | Stored): Result.Result<NonNullable<Stored>, NotFoundError> => {
  return Result.fromNullishOr(stored, () => {
    return NotFoundError.make({ message: 'Composition not found' });
  });
};

/**
 * Fails with StorageConflictError when a conditional write lost to a concurrent change.
 */
const requireConditionalWrite = <Written>(written: null | Written): Result.Result<NonNullable<Written>, StorageConflictError> => {
  return Result.fromNullishOr(written, () => {
    return StorageConflictError.make({ message: 'Draft changed concurrently; retry the same operation' });
  });
};

/**
 * Composition repository backed by the user's R2 storage.
 */
export class R2Compositions implements CompositionRepository {
  readonly storage: UserStorage;

  /**
   * Lists the user's drafts up to the listing limit.
   */
  get list() {
    return Effect.gen({ self: this }, function* () {
      const page = yield* this.storage.list(DRAFTS_PREFIX, Composition, { limit: LISTED_DRAFTS_LIMIT });

      return page.items;
    });
  }

  /**
   * Stores drafts in the given user storage.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Loads a draft, or null when it does not exist.
   */
  get(id: string) {
    return Effect.gen({ self: this }, function* () {
      const path = yield* requireDraftPath(id);

      return yield* this.storage.read(path, Composition);
    });
  }

  /**
   * Records a submitted generation on the stored draft with a conditional write, retrying
   * when another request changed the draft at the same time.
   */
  markSubmitted(id: string, requestId: string, now: DateTime.Utc) {
    /**
     * One read-modify-write attempt that only succeeds when the draft is unchanged since it
     * was read.
     */
    const markOnce = Effect.gen({ self: this }, function* () {
      const path = yield* requireDraftPath(id);
      const stored = yield* this.storage.blob(path);
      const object = yield* Effect.fromResult(requireStoredDraft(stored));
      const current = yield* this.storage.decode(object, Composition);
      const written = yield* this.storage.write({ onlyIf: { etagMatches: object.etag }, path, schema: Composition, value: current.markSubmitted(requestId, now) });
      yield* Effect.fromResult(requireConditionalWrite(written));
    });

    return markOnce.pipe(Effect.retry({ times: CONFLICT_RETRIES, while: Predicate.isTagged('StorageConflictError') }));
  }

  /**
   * Writes the draft unconditionally.
   */
  save(composition: Composition) {
    return this.storage.write({ path: draftPath(composition.id), schema: Composition, value: composition }).pipe(Effect.asVoid);
  }
}
