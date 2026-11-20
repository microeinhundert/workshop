import { Array, Effect, Option, Predicate, Result } from 'effect';

import { type GenerationRecord, GenerationRecordSchema, isListedRecord } from '@/features/generations/model/generation-record';
import type { GenerationRepository } from '@/features/generations/model/generation-repository';
import { refusedSave, WRITTEN } from '@/features/generations/model/save-outcome';
import type { ObjectBody, ObjectVersion, ObjectWriteCondition } from '@/shared/api/object-bucket';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { storedRecord } from '@/shared/api/stored-record';
import { domain } from '@/shared/lib/domain-effect';
import { presentText } from '@/shared/lib/present-text';
import { type GenerationRef, requireIdentifier } from '@/shared/model/identifiers';
import { StorageConflictError } from '@/shared/model/studio-failures';

/**
 * A generation as its stored JSON record.
 */
const GENERATION_RECORD = storedRecord(GenerationRecordSchema);

/**
 * Records listed per page, matching the gallery and history page size.
 */
const PAGE_LIMIT = 50;

/**
 * How often a save retries after losing a concurrent write race before giving up.
 */
const SAVE_RETRIES = 3;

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
    const written = yield* this.storage.write({ onlyIf: { etagDoesNotMatch: '*' }, path: this.path(generation.ref), record: GENERATION_RECORD, value: generation });

    return Option.isSome(written);
  });

  /**
   * Decodes the record the stored object currently holds, or none when no object is stored.
   */
  readonly currentRecord = Effect.fnUntraced({ self: this }, function* (object: Option.Option<ObjectBody>) {
    return yield* Effect.transposeOption(
      Option.map(object, (found) => {
        return this.storage.decode(found, GENERATION_RECORD);
      }),
    );
  });

  /**
   * Reads one page of visible records under a storage prefix.
   */
  readonly page = Effect.fnUntraced({ self: this }, function* (prefix: string, cursor?: string) {
    const page = yield* this.storage.list(prefix, GENERATION_RECORD, listOptions(cursor));

    return { items: Array.filter(page.items, isListedRecord), nextCursor: page.nextCursor };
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
   * Overwrites a record with optimistic concurrency, retrying lost races. A save the domain refuses, such as one that
   * would resurrect a deleted record, reports why instead of writing.
   */
  readonly save = Effect.fn('R2Generations.save')(
    { self: this },
    function* (generation: GenerationRecord) {
      const path = this.path(generation.ref);
      const object = yield* this.storage.blob(path);
      const stored = yield* this.currentRecord(object);
      const refusal = refusedSave(stored, generation);

      if (Option.isSome(refusal)) {
        return refusal.value;
      }

      const written = yield* this.storage.write({ onlyIf: writeCondition(object), path, record: GENERATION_RECORD, value: generation });

      if (Option.isNone(written)) {
        return yield* StorageConflictError.make({ message: 'Generation changed concurrently; retry the same operation' });
      }

      return WRITTEN;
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
    return this.storage.read(this.path(ref), GENERATION_RECORD);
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
