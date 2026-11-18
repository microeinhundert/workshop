import type { R2Conditional, R2Object } from '@cloudflare/workers-types';
import { Effect, Predicate, Result } from 'effect';

import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord, GenerationRepository } from '@/features/generations/model/ports';
import { isPresentText } from '@/features/generations/model/text';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { StorageConflictError } from '@/shared/model/errors';
import { type GenerationRef, requireIdentifier } from '@/shared/model/identity';
import type { Operation } from '@/shared/model/ports';
import { JobSchema } from '@/shared/model/schemas';

const PAGE_LIMIT = 50;

const SAVE_RETRIES = 3;

type StoredJob = typeof JobSchema.Type;

const toGenerationRecord = (record: StoredJob): GenerationRecord => {
  if ('kind' in record && record.kind === 'bulk') {
    return new BulkGeneration(record);
  }
  return new Generation(record);
};

const isListedJob = (record: StoredJob) => {
  if (record.status === 'Deleted') {
    return false;
  }
  return !('batch_id' in record && isPresentText(record.batch_id));
};

const writeCondition = (object: null | R2Object): R2Conditional => {
  if (object === null) {
    return { etagDoesNotMatch: '*' };
  }
  return { etagMatches: object.etag };
};

const cursorOption = (cursor: string | undefined) => {
  if (!isPresentText(cursor)) {
    return {};
  }
  return { cursor };
};

const draftPrefix = (draft: string) => {
  return Result.gen(function* () {
    const draftId = yield* requireIdentifier(draft);
    return `jobs/${draftId}/`;
  });
};

export class R2Generations implements GenerationRepository {
  readonly storage: UserStorage;

  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  claim(generation: GenerationRecord) {
    return Effect.gen({ self: this }, function* () {
      const written = yield* this.storage.write(this.path(generation.ref), generation.toJSON(), { onlyIf: { etagDoesNotMatch: '*' } });
      return written !== null;
    });
  }

  get(ref: GenerationRef) {
    return Effect.gen({ self: this }, function* () {
      const record = yield* this.storage.read(this.path(ref), JobSchema);
      if (record === null) {
        return null;
      }
      return toGenerationRecord(record);
    });
  }

  list(draft: string, cursor?: string) {
    return Effect.gen({ self: this }, function* () {
      const prefix = yield* domain(() => {
        return draftPrefix(draft);
      });
      return yield* this.page(prefix, cursor);
    });
  }

  listAll(cursor?: string) {
    return this.page('jobs/', cursor);
  }

  page(prefix: string, cursor?: string) {
    return Effect.gen({ self: this }, function* () {
      const page = yield* this.storage.list(prefix, JobSchema, { limit: PAGE_LIMIT, ...cursorOption(cursor) });
      return {
        cursor: page.cursor,
        items: page.items.filter(isListedJob).map(toGenerationRecord),
      };
    });
  }

  path(ref: GenerationRef) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }

  save(generation: GenerationRecord): Operation<boolean> {
    return Effect.gen({ self: this }, function* () {
      const path = this.path(generation.ref);
      const object = yield* this.storage.blob(path);
      if (object !== null) {
        const current = yield* this.storage.decode(object, JobSchema);
        if (current.status === 'Deleted' && !generation.deleted) {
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
