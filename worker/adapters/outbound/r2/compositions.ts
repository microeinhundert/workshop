import { Effect, Result } from 'effect';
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
  list() {
    return this.storage
      .list('drafts/', CompositionSchema, { limit: 30 })
      .pipe(Effect.map((page) => page.items.map((record) => new Composition(record))));
  }
}
