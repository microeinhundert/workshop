import { NotFoundError, StorageConflictError } from '../../../application/errors.ts';
import { Effect, Predicate, Result } from 'effect';
import { Composition } from '../../../domain/composition.ts';
import { CompositionSchema } from '../../../domain/schemas.ts';
import { identifier } from '../../../domain/identity.ts';
import { domain } from '../../../application/effects.ts';
import type { CompositionRepository } from '../../../application/ports.ts';
import type { UserStorage } from './user-storage.ts';
export class R2Compositions implements CompositionRepository {
  readonly storage: UserStorage;
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
  get(id: string) {
    return domain(() => identifier(id).pipe(Result.map((id) => `drafts/${id}`))).pipe(
      Effect.flatMap((key) => this.storage.read(key, CompositionSchema)),
      Effect.map((record) => (record ? new Composition(record) : null)),
    );
  }
  save(composition: Composition) {
    return this.storage
      .write(`drafts/${composition.id}`, composition.toJSON())
      .pipe(Effect.asVoid);
  }
  markSubmitted(id: string, requestId: string, now: string) {
    const self = this;
    return Effect.gen(function* () {
      const path = `drafts/${yield* domain(() => identifier(id))}`;
      const object = yield* self.storage.blob(path);
      if (!object)
        return yield* Effect.fail(new NotFoundError('Composition not found'));
      const current = yield* self.storage.decode(object, CompositionSchema);
      const written = yield* self.storage.write(
        path,
        { ...current, lastJob: requestId, updated: now },
        { onlyIf: { etagMatches: object.etag } },
      );
      if (!written)
        return yield* Effect.fail(
          new StorageConflictError(
            'Draft changed concurrently; retry the same operation',
          ),
        );
    }).pipe(
      Effect.retry({ times: 3, while: Predicate.isTagged('StorageConflictError') }),
    );
  }
  list() {
    return this.storage
      .list('drafts/', CompositionSchema, { limit: 30 })
      .pipe(Effect.map((page) => page.items.map((record) => new Composition(record))));
  }
}
