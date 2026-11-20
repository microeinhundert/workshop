import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { scriptedOperation } from '#tests/helpers/scripted-operation.ts';
import type { ObjectBucket } from '@/shared/api/object-bucket';

/**
 * A bucket whose stored objects a test can read: the R2 operations Studio uses, plus the in-memory object map.
 */
export type StoredBucket = ObjectBucket & Pick<MemoryBucket, 'objects'>;

/**
 * An in-memory bucket whose writes and deletes are scripted operations: each records its calls and, unless a test
 * scripts an answer, stores or removes the object like the plain `MemoryBucket`. `stored` is the plain bucket behind
 * them, for a script that must do the real work itself.
 */
export const scriptedBucket = () => {
  const stored = new MemoryBucket();
  const puts = scriptedOperation(stored.put);
  const deletes = scriptedOperation(stored.delete);

  return { delete: deletes.run, deletes, get: stored.get, head: stored.head, list: stored.list, objects: stored.objects, put: puts.run, puts, stored };
};

/**
 * A bucket with scripted writes and deletes.
 */
export type ScriptedBucket = ReturnType<typeof scriptedBucket>;
