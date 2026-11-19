import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { generationRef, previewPrefix, resultKey } from '#tests/helpers/addresses.ts';
import { storedKeys } from '#tests/helpers/bucket.ts';
import { encodeJson } from '#tests/helpers/wire.ts';
import { responseBytes } from '#tests/helpers/worker-requests.ts';
import { storageAdapters } from '@/app/r2-storage';
import { Generation } from '@/features/generations/model/generation';
import { SaveOutcomeSchema, WRITTEN } from '@/features/generations/model/save-outcome';
import { asset } from '@/shared/api/r2-asset';
import { OperationError, StorageConflictError } from '@/shared/model/errors';

/**
 * Generation whose storage the tests manage.
 */
const REF = generationRef('draft', 'request');

/**
 * Wire form of the managed generation.
 */
const WIRE_REF = { draft_id: 'draft', request_id: 'request' };

/**
 * Pending generation record the conditional-write tests save.
 */
const job = () => {
  return Generation.make({ created: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'), draft_id: REF.draftId, id: REF.requestId, resolution: '2k', status: 'Pending' });
};

/**
 * Storage adapters for alice over a bucket.
 */
const adapters = (bucket: MemoryBucket) => {
  return storageAdapters(bucket, 'alice');
};

/**
 * Stored object as the platform R2 binding returns it; a missing object fails the test.
 */
const r2Object = (bucket: MemoryBucket, key: string) => {
  const stored = Effect.promise(() => {
    return bucket.get(key);
  });

  return Effect.flatMap(stored, Effect.fromNullishOr);
};

/**
 * Writes an object through the bucket's Promise API as an Effect.
 */
const storeObject = (bucket: MemoryBucket, key: string, value: string | Uint8Array) => {
  return Effect.promise(() => {
    return bucket.put(key, value);
  });
};

/**
 * Makes every write lose to a concurrent deletion: it stores a tombstone and reports a conditional conflict.
 */
const losingToDeletion = (bucket: MemoryBucket) => {
  const write = bucket.put.bind(bucket);

  return vi.spyOn(bucket, 'put').mockImplementation((key) => {
    return Effect.runPromise(
      Effect.gen(function* () {
        const tombstone = yield* encodeJson({ created: '2026-01-01T00:00:00.000Z', draft_id: 'draft', id: 'request', resolution: '2k', status: 'Deleted' });
        yield* Effect.promise(() => {
          return write(key, tombstone);
        });

        return null;
      }),
    );
  });
};

/**
 * Stores preview variants spanning three storage listing pages.
 */
const storeThreePagesOfPreviews = (bucket: MemoryBucket) => {
  return Effect.forEach(
    Array.range(0, 204),
    (index) => {
      return storeObject(bucket, previewPrefix(WIRE_REF) + index, 'preview');
    },
    { concurrency: 1, discard: true },
  );
};

describe('Scoped preview storage cleanup', () => {
  it.effect('removes variants beyond the first storage page', () => {
    const bucket = new MemoryBucket();

    return Effect.gen(function* () {
      yield* storeThreePagesOfPreviews(bucket);
      yield* adapters(bucket).results.removePreviews(REF);
      expect(storedKeys(bucket)).toStrictEqual([]);
    });
  });

  it.effect('deletes each listed page in one batched call', () => {
    const bucket = new MemoryBucket();
    const deletion = vi.spyOn(bucket, 'delete');

    return Effect.gen(function* () {
      yield* storeThreePagesOfPreviews(bucket);
      yield* adapters(bucket).results.removePreviews(REF);
      expect(deletion).toHaveBeenCalledTimes(3);
    });
  });

  it.effect('preserves another owner’s variants', () => {
    const bucket = new MemoryBucket();
    const other = `${previewPrefix(WIRE_REF, 'bob')}v1/gallery-480`;

    return Effect.gen(function* () {
      yield* storeObject(bucket, other, 'preview');
      yield* adapters(bucket).results.removePreviews(REF);
      expect(storedKeys(bucket)).toContain(other);
    });
  });

  it.effect('preserves the original result during preview-only cleanup', () => {
    const bucket = new MemoryBucket();

    return Effect.gen(function* () {
      yield* storeObject(bucket, resultKey(WIRE_REF), 'original');
      yield* storeObject(bucket, `${previewPrefix(WIRE_REF)}v1/gallery-480`, 'preview');
      yield* adapters(bucket).results.removePreviews(REF);
      expect(storedKeys(bucket)).toContain(resultKey(WIRE_REF));
    });
  });
});

describe('Conditional generation writes', () => {
  it.effect('bounds conditional conflicts to four attempts', () => {
    const bucket = new MemoryBucket();
    const put = vi.spyOn(bucket, 'put').mockResolvedValue(null);

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(adapters(bucket).generations.save(job()));
      assertInstanceOf(failure, StorageConflictError);
      expect(put).toHaveBeenCalledTimes(4);
    });
  });

  it.effect('can save after a transient conditional conflict', () => {
    const bucket = new MemoryBucket();
    vi.spyOn(bucket, 'put').mockResolvedValueOnce(null);

    return Effect.gen(function* () {
      const outcome = yield* adapters(bucket).generations.save(job());
      expect(outcome).toStrictEqual(WRITTEN);
    });
  });

  it.effect('does not retry ordinary storage failures', () => {
    const bucket = new MemoryBucket();
    const put = vi.spyOn(bucket, 'put').mockRejectedValue(new Error('Storage unavailable'));

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(adapters(bucket).generations.save(job()));
      assertInstanceOf(failure, OperationError);
      expect(put).toHaveBeenCalledTimes(1);
    });
  });

  it.effect('does not replace a tombstone when retrying a conditional conflict', () => {
    const bucket = new MemoryBucket();
    const put = losingToDeletion(bucket);

    return Effect.gen(function* () {
      const outcome = yield* adapters(bucket).generations.save(job());
      expect(SaveOutcomeSchema.guards.Deleted(outcome)).toBe(true);
      expect(put).toHaveBeenCalledTimes(1);
    });
  });
});

describe('Native R2 image streams', () => {
  it.effect('passes through the original stream without wrapping it', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeObject(bucket, 'image', Uint8Array.of(1, 2, 3));
      const object = yield* r2Object(bucket, 'image');
      const stored = yield* Effect.flatMap(asset(Option.some(object)), Effect.fromOption);
      expect(stored.body).toBe(object.body);
    });
  });

  it.effect('leaves the original bytes available for HTTP delivery', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const bytes = Uint8Array.of(1, 2, 3);
      yield* storeObject(bucket, 'image', bytes);
      const object = yield* r2Object(bucket, 'image');
      const stored = yield* Effect.flatMap(asset(Option.some(object)), Effect.fromOption);
      const { body } = stored;
      assertInstanceOf(body, ReadableStream);
      const delivered = yield* responseBytes(new Response(body));
      expect(delivered).toStrictEqual(bytes);
    });
  });

  it.effect('rejects an invalid platform body through the typed error channel', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeObject(bucket, 'image', Uint8Array.of(1));
      const object = yield* r2Object(bucket, 'image');
      const failure = yield* Effect.flip(asset(Option.some({ ...object, body: null })));
      expect(failure).toBeInstanceOf(OperationError);
    });
  });
});
