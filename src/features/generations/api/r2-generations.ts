import { Array, Effect, Option, pipe, Predicate, Result, Schema } from 'effect';

import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord, GenerationRepository } from '@/features/generations/model/ports';
import type { ObjectBody, ObjectVersion, ObjectWriteCondition } from '@/shared/api/object-bucket';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { isPresentText, presentText } from '@/shared/lib/text';
import { StorageConflictError } from '@/shared/model/errors';
import { type GenerationRef, requireIdentifier } from '@/shared/model/identity';
import type { Operation } from '@/shared/model/ports';
import { BulkSchema, JobSchema } from '@/shared/model/schemas';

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
 * Whether a decoded record is a generation group rather than an individual generation.
 */
const isStoredGroup = Schema.is(BulkSchema);

/**
 * Wraps a stored record in its domain class, telling groups and individual generations apart by kind.
 */
const toGenerationRecord = (record: StoredJob): GenerationRecord => {
  if (isStoredGroup(record)) {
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

  return isStoredGroup(record) || !isPresentText(record.batch_id);
};

/**
 * Wraps the listed records in their domain classes, skipping deleted records and group members.
 */
const listedRecords = (records: readonly StoredJob[]) => {
  return pipe(records, Array.filter(isListedJob), Array.map(toGenerationRecord));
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

      return Predicate.isNotNull(written);
    });
  }

  /**
   * Reads one record, or `null` when it does not exist.
   */
  get(ref: GenerationRef) {
    return Effect.gen({ self: this }, function* () {
      const record = yield* this.storage.read(this.path(ref), JobSchema);

      return Option.fromNullOr(record).pipe(Option.map(toGenerationRecord), Option.getOrNull);
    });
  }

  /**
   * Whether the stored object exists and holds a deletion tombstone.
   */
  isDeletedObject(object: Option.Option<ObjectBody>) {
    return Effect.gen({ self: this }, function* () {
      if (Option.isNone(object)) {
        return false;
      }

      const current = yield* this.storage.decode(object.value, JobSchema);

      return current.status === 'Deleted';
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
      const page = yield* this.storage.list(prefix, JobSchema, listOptions(cursor));

      return {
        cursor: page.cursor,
        items: listedRecords(page.items),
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
      const object = Option.fromNullOr(yield* this.storage.blob(path));

      const isTombstoned = yield* this.isDeletedObject(object);

      if (isTombstoned && !generation.isDeleted) {
        return false;
      }

      const written = yield* this.storage.write(path, generation.toJSON(), { onlyIf: writeCondition(object) });

      if (Predicate.isNull(written)) {
        return yield* Effect.fail(new StorageConflictError({ message: 'Generation changed concurrently; retry the same operation' }));
      }

      return true;
    }).pipe(Effect.retry({ times: SAVE_RETRIES, while: Predicate.isTagged('StorageConflictError') }));
  }
}
