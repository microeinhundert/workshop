import { Effect, Predicate, Result } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import type { CompositionRepository } from '@/features/drafts/model/ports';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { NotFoundError, StorageConflictError } from '@/shared/model/errors';
import { requireIdentifier } from '@/shared/model/identity';
import { CompositionSchema } from '@/shared/model/schemas';

const DRAFTS_PREFIX = 'drafts/';

const LISTED_DRAFTS_LIMIT = 30;

const CONFLICT_RETRIES = 3;

const draftPath = (draftId: string) => {
  return `${DRAFTS_PREFIX}${draftId}`;
};

const requireDraftPath = (id: string) => {
  return domain(() => {
    return Result.map(requireIdentifier(id), draftPath);
  });
};

const requireStoredDraft = <Stored>(stored: null | Stored): Result.Result<Stored, NotFoundError> => {
  if (stored === null) {
    return Result.fail(new NotFoundError('Composition not found'));
  }
  return Result.succeed(stored);
};

const requireConditionalWrite = (written: unknown): Result.Result<void, StorageConflictError> => {
  if (written === null) {
    return Result.fail(new StorageConflictError('Draft changed concurrently; retry the same operation'));
  }
  return Result.void;
};

export class R2Compositions implements CompositionRepository {
  readonly storage: UserStorage;

  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  get(id: string) {
    return Effect.gen({ self: this }, function* () {
      const path = yield* requireDraftPath(id);
      const record = yield* this.storage.read(path, CompositionSchema);
      if (record === null) {
        return null;
      }
      return new Composition(record);
    });
  }

  list() {
    return Effect.gen({ self: this }, function* () {
      const page = yield* this.storage.list(DRAFTS_PREFIX, CompositionSchema, { limit: LISTED_DRAFTS_LIMIT });
      return page.items.map((record) => {
        return new Composition(record);
      });
    });
  }

  markSubmitted(id: string, requestId: string, now: string) {
    const markOnce = Effect.gen({ self: this }, function* () {
      const path = yield* requireDraftPath(id);
      const stored = yield* this.storage.blob(path);
      const object = yield* Effect.fromResult(requireStoredDraft(stored));
      const current = yield* this.storage.decode(object, CompositionSchema);
      const written = yield* this.storage.write(path, { ...current, lastJob: requestId, updated: now }, { onlyIf: { etagMatches: object.etag } });
      yield* Effect.fromResult(requireConditionalWrite(written));
    });
    return markOnce.pipe(Effect.retry({ times: CONFLICT_RETRIES, while: Predicate.isTagged('StorageConflictError') }));
  }

  save(composition: Composition) {
    return this.storage.write(draftPath(composition.id), composition.toJSON()).pipe(Effect.asVoid);
  }
}
