import { Effect, Predicate, Result } from 'effect';

import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord, GenerationRepository } from '@/features/generations/model/ports';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { StorageConflictError } from '@/shared/model/errors';
import { requireIdentifier, type GenerationRef } from '@/shared/model/identity';
import type { Operation } from '@/shared/model/ports';
import { JobSchema } from '@/shared/model/schemas';
function entity(record: typeof JobSchema.Type): GenerationRecord {
  return 'kind' in record && record.kind === 'bulk' ? new BulkGeneration(record) : new Generation(record);
}
export class R2Generations implements GenerationRepository {
  readonly storage: UserStorage;
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
  path(ref: GenerationRef) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }
  get(ref: GenerationRef) {
    return this.storage.read(this.path(ref), JobSchema).pipe(Effect.map((record) => (record ? entity(record) : null)));
  }
  save(generation: GenerationRecord): Operation<boolean> {
    const self = this;
    return Effect.gen(function* () {
      const object = yield* self.storage.blob(self.path(generation.ref));
      const current = object ? yield* self.storage.decode(object, JobSchema) : null;
      if (current?.status === 'Deleted' && !generation.deleted) return false;
      const written = yield* self.storage.write(self.path(generation.ref), generation.toJSON(), { onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' } });
      if (written) return true;
      return yield* Effect.fail(new StorageConflictError('Generation changed concurrently; retry the same operation'));
    }).pipe(Effect.retry({ times: 3, while: Predicate.isTagged('StorageConflictError') }));
  }
  claim(generation: GenerationRecord) {
    return this.storage
      .write(this.path(generation.ref), generation.toJSON(), {
        onlyIf: { etagDoesNotMatch: '*' },
      })
      .pipe(Effect.map(Boolean));
  }
  page(prefix: string, cursor?: string) {
    return this.storage.list(prefix, JobSchema, { limit: 50, ...(cursor ? { cursor } : {}) }).pipe(
      Effect.map((page) => ({
        items: page.items.filter((record) => record.status !== 'Deleted' && !('batch_id' in record && record.batch_id)).map(entity),
        cursor: page.cursor,
      })),
    );
  }
  list(draft: string, cursor?: string) {
    return domain(() => requireIdentifier(draft).pipe(Result.map((id) => `jobs/${id}/`))).pipe(Effect.flatMap((prefix) => this.page(prefix, cursor)));
  }
  listAll(cursor?: string) {
    return this.page('jobs/', cursor);
  }
}
