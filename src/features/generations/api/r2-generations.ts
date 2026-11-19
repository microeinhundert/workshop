import { Array, Effect, Option, Predicate, Result } from 'effect';

import { type GenerationRecord, GenerationRecordSchema, isBulkGeneration } from '@/features/generations/model/generation-record';
import type { GenerationRepository } from '@/features/generations/model/ports';
import type { ObjectBody, ObjectVersion, ObjectWriteCondition } from '@/shared/api/object-bucket';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { presentText } from '@/shared/lib/text';
import { StorageConflictError } from '@/shared/model/errors';
import { type GenerationRef, requireIdentifier } from '@/shared/model/identity';

/**
 * Records listed per page, matching the gallery and history page size.
 */
const PAGE_LIMIT = 50;

/**
 * How often a save retries after losing a concurrent write race before giving up.
 */
const SAVE_RETRIES = 3;

/**
 * Whether a record belongs in listings: deleted records and group members are hidden, since members show
 * through their group.
 */
const isListedJob = (record: GenerationRecord) => {
  if (record.isDeleted) {
    return false;
  }

  return isBulkGeneration(record) || Predicate.isUndefined(record.batch_id);
};

/**
 * The R2 precondition that makes a save fail when the object changed since it was read.
 */
const writeCondition = (object: Option.Option<ObjectVersion>): ObjectWriteCondition => {
  return Option.match(object, {
    onNone: () => {
      return { etagDoesNotMatch: '*' };
    },
    onSome: (current) => {
      return { etagMatches: current.etag };
    },
  });
};

/**
 * List options for one page, continuing from the cursor when it has content.
 */
const listOptions = (cursor: string | undefined) => {
  return Option.match(presentText(cursor), {
    onNone: () => {
      return { limit: PAGE_LIMIT };
    },
    onSome: (next) => {
      return { cursor: next, limit: PAGE_LIMIT };
    },
  });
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
   * Writes a new record only when none exists yet, returning whether this caller won the claim.
   */
  readonly claim = Effect.fn('R2Generations.claim')({ self: this }, function* (generation: GenerationRecord) {
    const written = yield* this.storage.write({ onlyIf: { etagDoesNotMatch: '*' }, path: this.path(generation.ref), schema: GenerationRecordSchema, value: generation });

    return Option.isSome(written);
  });

  /**
   * Whether the stored object exists and holds a deletion tombstone.
   */
  readonly isDeletedObject = Effect.fnUntraced({ self: this }, function* (object: Option.Option<ObjectBody>) {
    if (Option.isNone(object)) {
      return false;
    }

    const current = yield* this.storage.decode(object.value, GenerationRecordSchema);

    return current.isDeleted;
  });

  /**
   * Reads one page of visible records under a storage prefix.
   */
  readonly page = Effect.fnUntraced({ self: this }, function* (prefix: string, cursor?: string) {
    const page = yield* this.storage.list(prefix, GenerationRecordSchema, listOptions(cursor));

    return { cursor: page.cursor, items: Array.filter(page.items, isListedJob) };
  });

  /**
   * Lists one draft's visible records.
   */
  readonly list = Effect.fn('R2Generations.list')({ self: this }, function* (draft: string, cursor?: string) {
    const prefix = yield* domain(() => {
      return draftPrefix(draft);
    });

    return yield* this.page(prefix, cursor);
  });

  /**
   * Overwrites a record with optimistic concurrency, retrying lost races. Returns `false` instead of
   * resurrecting a record that was deleted meanwhile.
   */
  readonly save = Effect.fn('R2Generations.save')(
    { self: this },
    function* (generation: GenerationRecord) {
      const path = this.path(generation.ref);
      const object = yield* this.storage.blob(path);
      const isTombstoned = yield* this.isDeletedObject(object);

      if (isTombstoned && !generation.isDeleted) {
        return false;
      }

      const written = yield* this.storage.write({ onlyIf: writeCondition(object), path, schema: GenerationRecordSchema, value: generation });

      if (Option.isNone(written)) {
        return yield* StorageConflictError.make({ message: 'Generation changed concurrently; retry the same operation' });
      }

      return true;
    },
    Effect.retry({ times: SAVE_RETRIES, while: Predicate.isTagged('StorageConflictError') }),
  );

  /**
   * Creates the repository over the given user storage.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Reads one record, or none when it does not exist.
   */
  get(ref: GenerationRef) {
    return this.storage.read(this.path(ref), GenerationRecordSchema);
  }

  /**
   * Lists visible records across all drafts.
   */
  listAll(cursor?: string) {
    return this.page('jobs/', cursor);
  }

  /**
   * The storage key of a record.
   */
  path(ref: GenerationRef) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }
}
