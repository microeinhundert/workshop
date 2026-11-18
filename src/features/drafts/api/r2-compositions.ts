import { Effect, Predicate, Result } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import type { CompositionRepository } from '@/features/drafts/model/ports';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { NotFoundError, StorageConflictError } from '@/shared/model/errors';
import { requireIdentifier } from '@/shared/model/identity';
import { CompositionSchema } from '@/shared/model/schemas';
export class R2Compositions implements CompositionRepository {
  readonly storage: UserStorage;
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
  get(id: string) {
    return domain(() => requireIdentifier(id).pipe(Result.map((id) => `drafts/${id}`))).pipe(
      Effect.flatMap((key) => this.storage.read(key, CompositionSchema)),
      Effect.map((record) => (record ? new Composition(record) : null)),
    );
  }
  save(composition: Composition) {
    return this.storage.write(`drafts/${composition.id}`, composition.toJSON()).pipe(Effect.asVoid);
  }
  markSubmitted(id: string, requestId: string, now: string) {
    const self = this;
    return Effect.gen(function* () {
      const path = `drafts/${yield* domain(() => requireIdentifier(id))}`;
      const object = yield* self.storage.blob(path);
      if (!object) return yield* Effect.fail(new NotFoundError('Composition not found'));
      const current = yield* self.storage.decode(object, CompositionSchema);
      const written = yield* self.storage.write(path, { ...current, lastJob: requestId, updated: now }, { onlyIf: { etagMatches: object.etag } });
      if (!written) return yield* Effect.fail(new StorageConflictError('Draft changed concurrently; retry the same operation'));
    }).pipe(Effect.retry({ times: 3, while: Predicate.isTagged('StorageConflictError') }));
  }
  list() {
    return this.storage.list('drafts/', CompositionSchema, { limit: 30 }).pipe(Effect.map((page) => page.items.map((record) => new Composition(record))));
  }
}
