import { type DateTime, Effect, type Option, Predicate, Result, Struct } from 'effect';

import type { CompositionRepository } from '#src/features/drafts/model/composition-repository.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import type { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { storedRecord } from '#src/shared/api/stored-record.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { requireIdentifier } from '#src/shared/model/identifiers.ts';
import { NotFoundError, StorageConflictError } from '#src/shared/model/studio-failures.ts';

/**
 * A draft as its stored JSON record.
 */
const COMPOSITION_RECORD = storedRecord(Composition);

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
const requireStoredDraft = <Stored>(stored: Option.Option<Stored>): Result.Result<Stored, NotFoundError> => {
  return Result.fromOption(stored, () => {
    return NotFoundError.make({
      message: 'Composition not found',
    });
  });
};

/**
 * Fails with StorageConflictError when a conditional write lost to a concurrent change.
 */
const requireConditionalWrite = <Written>(written: Option.Option<Written>): Result.Result<Written, StorageConflictError> => {
  return Result.fromOption(written, () => {
    return StorageConflictError.make({
      message: 'Draft changed concurrently; retry the same operation',
    });
  });
};

/**
 * Composition repository backed by the user's R2 storage.
 */
export class R2Compositions implements CompositionRepository {
  readonly storage: UserStorage;

  /**
   * Loads a draft, or none when it does not exist.
   */
  readonly get = Effect.fn('R2Compositions.get')(
    {
      self: this,
    },
    function* (id: string) {
      const path = yield* requireDraftPath(id);

      return yield* this.storage.read(path, COMPOSITION_RECORD);
    },
  );

  /**
   * Records a submitted generation on the stored draft with a conditional read-modify-write that only succeeds when
   * the draft is unchanged since it was read, retrying when another request changed the draft at the same time.
   */
  readonly markSubmitted = Effect.fn('R2Compositions.markSubmitted')(
    {
      self: this,
    },
    function* (id: string, requestId: string, now: DateTime.Utc) {
      const path = yield* requireDraftPath(id);
      const stored = yield* this.storage.blob(path);
      const object = yield* Effect.fromResult(requireStoredDraft(stored));
      const current = yield* this.storage.decode(object, COMPOSITION_RECORD);

      const written = yield* this.storage.write({
        onlyIf: {
          etagMatches: object.etag,
        },
        path,
        record: COMPOSITION_RECORD,
        value: current.markSubmitted(requestId, now),
      });

      yield* Effect.fromResult(requireConditionalWrite(written));
    },
    Effect.retry({
      times: CONFLICT_RETRIES,
      while: Predicate.isTagged('StorageConflictError'),
    }),
  );

  /**
   * Lists the user's drafts up to the listing limit.
   */
  get list() {
    return this.storage
      .list(DRAFTS_PREFIX, COMPOSITION_RECORD, {
        limit: LISTED_DRAFTS_LIMIT,
      })
      .pipe(Effect.map(Struct.get('items')));
  }

  /**
   * Stores drafts in the given user storage.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Writes the draft unconditionally.
   */
  save(composition: Composition) {
    return this.storage
      .write({
        path: draftPath(composition.id),
        record: COMPOSITION_RECORD,
        value: composition,
      })
      .pipe(Effect.asVoid);
  }
}
