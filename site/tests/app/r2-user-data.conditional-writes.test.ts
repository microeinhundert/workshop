import { assert, describe, it, vi } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { generation } from '#tests/helpers/generation-records.ts';
import { ownerAdapters } from '#tests/helpers/owner-storage.ts';
import { encodeJson } from '#tests/helpers/wire.ts';
import { SaveOutcomeSchema, WRITTEN } from '@/features/generations/model/save-outcome';
import { OperationError, StorageConflictError } from '@/shared/model/studio-failures';

/**
 * The stored form of the saved generation after a concurrent deletion.
 */
const TOMBSTONE = encodeJson({ created: '2026-01-01T00:00:00.000Z', draftId: 'draft', requestId: 'request', resolution: '2k', status: 'Deleted' });

/**
 * Makes every write lose to a concurrent deletion: it stores the tombstone and reports a conditional conflict.
 */
const losingToDeletion = (bucket: MemoryBucket, tombstone: string) => {
  const write = bucket.put.bind(bucket);

  return vi.spyOn(bucket, 'put').mockImplementation((key) => {
    return write(key, tombstone).then(() => {
      return null;
    });
  });
};

describe('Conditional generation writes', () => {
  it.effect('bounds conditional conflicts to four attempts', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const put = vi.spyOn(bucket, 'put').mockResolvedValue(null);

      const failure = yield* Effect.flip(ownerAdapters(bucket).generations.save(generation('Pending')));

      assertInstanceOf(failure, StorageConflictError);
      assert.lengthOf(put.mock.calls, 4);
    });
  });

  it.effect('can save after a transient conditional conflict', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      vi.spyOn(bucket, 'put').mockResolvedValueOnce(null);

      const outcome = yield* ownerAdapters(bucket).generations.save(generation('Pending'));

      assert.deepStrictEqual(outcome, WRITTEN);
    });
  });

  it.effect('does not retry ordinary storage failures', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const put = vi.spyOn(bucket, 'put').mockRejectedValue(new Error('Storage unavailable'));

      const failure = yield* Effect.flip(ownerAdapters(bucket).generations.save(generation('Pending')));

      assertInstanceOf(failure, OperationError);
      assert.lengthOf(put.mock.calls, 1);
    });
  });

  it.effect('does not replace a tombstone when retrying a conditional conflict', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const tombstone = yield* TOMBSTONE;
      const put = losingToDeletion(bucket, tombstone);

      const outcome = yield* ownerAdapters(bucket).generations.save(generation('Pending'));

      assert.isTrue(SaveOutcomeSchema.guards.Deleted(outcome));
      assert.lengthOf(put.mock.calls, 1);
    });
  });
});
