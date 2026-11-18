import type { R2Conditional, R2Object } from '@cloudflare/workers-types';
import { Effect, Predicate, Result } from 'effect';

import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord, GenerationRepository } from '@/features/generations/model/ports';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { isPresentText } from '@/shared/lib/text';
import { StorageConflictError } from '@/shared/model/errors';
import { type GenerationRef, requireIdentifier } from '@/shared/model/identity';
import type { Operation } from '@/shared/model/ports';
import { JobSchema } from '@/shared/model/schemas';

/**
 * Records listed per page, matching the gallery and history page size.
 */
const PAGE_LIMIT = 50;

/**
 * How often a save retries after losing a concurrent write race before giving up.
 */
const SAVE_RETRIES = 3;

/**
 * A generation or group record as decoded from storage.
 */
type StoredJob = typeof JobSchema.Type;

/**
 * Wraps a stored record in its domain class, telling groups and individual generations apart by kind.
 */
const toGenerationRecord = (record: StoredJob): GenerationRecord => {
  if ('kind' in record && record.kind === 'bulk') {
    return new BulkGeneration(record);
  }

  return new Generation(record);
};

/**
 * Whether a record belongs in listings: deleted records and group members are hidden, since members show
 * through their group.
 */
const isListedJob = (record: StoredJob) => {
  if (record.status === 'Deleted') {
    return false;
  }

  return !('batch_id' in record && isPresentText(record.batch_id));
};

/**
 * The R2 precondition that makes a save fail when the object changed since it was read.
 */
const writeCondition = (object: null | R2Object): R2Conditional => {
  if (object === null) {
    return { etagDoesNotMatch: '*' };
  }

  return { etagMatches: object.etag };
};

/**
 * List options for a cursor, omitted when the cursor is empty.
 */
const cursorOption = (cursor: string | undefined) => {
  if (!isPresentText(cursor)) {
    return {};
  }

  return { cursor };
};

/**
 * The storage prefix holding one draft's records, validating the draft ID first.
 */
const draftPrefix = (draft: string) => {
  return Result.gen(function* () {
    const draftId = yield* requireIdentifier(draft);

    return `jobs/${draftId}/`;
  });
};

/**
 * Stores generation and group records as JSON objects in the user's R2 storage under `jobs/<draft>/<request>`.
 */
export class R2Generations implements GenerationRepository {
  readonly storage: UserStorage;

  /**
   * Creates the repository over the given user storage.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Writes a new record only when none exists yet, returning whether this caller won the claim.
   */
  claim(generation: GenerationRecord) {
    return Effect.gen({ self: this }, function* () {
      const written = yield* this.storage.write(this.path(generation.ref), generation.toJSON(), { onlyIf: { etagDoesNotMatch: '*' } });

      return written !== null;
    });
  }

  /**
   * Reads one record, or `null` when it does not exist.
   */
  get(ref: GenerationRef) {
    return Effect.gen({ self: this }, function* () {
      const record = yield* this.storage.read(this.path(ref), JobSchema);

      if (record === null) {
        return null;
      }

      return toGenerationRecord(record);
    });
  }

  /**
   * Lists one draft's visible records.
   */
  list(draft: string, cursor?: string) {
    return Effect.gen({ self: this }, function* () {
      const prefix = yield* domain(() => {
        return draftPrefix(draft);
      });

      return yield* this.page(prefix, cursor);
    });
  }

  /**
   * Lists visible records across all drafts.
   */
  listAll(cursor?: string) {
    return this.page('jobs/', cursor);
  }

  /**
   * Reads one page of visible records under a storage prefix.
   */
  page(prefix: string, cursor?: string) {
    return Effect.gen({ self: this }, function* () {
      const page = yield* this.storage.list(prefix, JobSchema, { limit: PAGE_LIMIT, ...cursorOption(cursor) });

      return {
        cursor: page.cursor,
        items: page.items.filter(isListedJob).map(toGenerationRecord),
      };
    });
  }

  /**
   * The storage key of a record.
   */
  path(ref: GenerationRef) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }

  /**
   * Overwrites a record with optimistic concurrency, retrying lost races. Returns `false` instead of
   * resurrecting a record that was deleted meanwhile.
   */
  save(generation: GenerationRecord): Operation<boolean> {
    return Effect.gen({ self: this }, function* () {
      const path = this.path(generation.ref);
      const object = yield* this.storage.blob(path);

      if (object !== null) {
        const current = yield* this.storage.decode(object, JobSchema);

        if (current.status === 'Deleted' && !generation.isDeleted) {
          return false;
        }
      }

      const written = yield* this.storage.write(path, generation.toJSON(), { onlyIf: writeCondition(object) });

      if (written === null) {
        return yield* Effect.fail(new StorageConflictError('Generation changed concurrently; retry the same operation'));
      }

      return true;
    }).pipe(Effect.retry({ times: SAVE_RETRIES, while: Predicate.isTagged('StorageConflictError') }));
  }
}
