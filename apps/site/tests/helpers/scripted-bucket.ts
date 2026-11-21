import { type ScriptedOperation, scriptedOperation } from '@studio/test-kit/scripted-operation.ts';

import type { ObjectBucket, ObjectVersion } from '#src/shared/api/object-bucket.ts';
import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';

/**
 * A bucket whose stored objects a test can read: the R2 operations Studio uses, plus the in-memory object map.
 */
export type StoredBucket = ObjectBucket & Pick<MemoryBucket, 'objects'>;

/**
 * A bucket with scripted writes and deletes, and the plain bucket behind them.
 */
export interface ScriptedBucket extends StoredBucket {
  readonly deletes: ScriptedOperation<Parameters<ObjectBucket['delete']>, Promise<void>>;
  readonly puts: ScriptedOperation<Parameters<ObjectBucket['put']>, Promise<null | ObjectVersion>>;
  readonly stored: MemoryBucket;
}

/**
 * An in-memory bucket whose writes and deletes are scripted operations: each records its calls and, unless a test
 * scripts an answer, stores or removes the object like the plain `MemoryBucket`. `stored` is the plain bucket behind
 * them, for a script that must do the real work itself.
 */
export const scriptedBucket = (): ScriptedBucket => {
  const stored = new MemoryBucket();
  const puts = scriptedOperation(stored.put);
  const deletes = scriptedOperation(stored.delete);

  return {
    delete: deletes.run,
    deletes,
    get: stored.get,
    head: stored.head,
    list: stored.list,
    objects: stored.objects,
    put: puts.run,
    puts,
    stored,
  };
};
