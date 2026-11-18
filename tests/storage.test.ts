import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Schema } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { storageAdapters } from '@/app/r2-storage';
import { Generation } from '@/features/generations/model/generation';
import { asset } from '@/shared/api/r2-asset';
import { OperationError, StorageConflictError } from '@/shared/model/errors';

import { generationRef, previewPrefix, resultKey } from './helpers/addresses.ts';
import { storedKeys } from './helpers/bucket.ts';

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
  return new Generation({ created: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'), draft_id: REF.draftId, id: REF.requestId, resolution: '2k', status: 'Pending' });
};

/**
 * Storage adapters for alice over a bucket.
 */
const adapters = (bucket: MemoryBucket) => {
  return storageAdapters(bucket, 'alice');
};

/**
 * Encodes a stored generation record as JSON text.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Json));

/**
 * Stored object, untyped so tests can pass it as a platform R2 body and corrupt it.
 */
const r2Object = async (bucket: MemoryBucket, key: string): Promise<any> => {
  return await bucket.get(key);
};

/**
 * Writes an object through the bucket's Promise API as an Effect.
 */
const storeText = (bucket: MemoryBucket, key: string, value: string) => {
  return Effect.promise(async () => {
    return await bucket.put(key, value);
  });
};

/**
 * Makes every write lose to a concurrent deletion: it stores a tombstone and reports a conditional conflict.
 */
const losingToDeletion = (bucket: MemoryBucket) => {
  const write = bucket.put.bind(bucket);

  return vi.spyOn(bucket, 'put').mockImplementation(async (key) => {
    await write(key, encodeJson({ created: '2026-01-01T00:00:00.000Z', draft_id: 'draft', id: 'request', resolution: '2k', status: 'Deleted' }));

    return null;
  });
};

describe('Scoped preview storage cleanup', () => {
  it.effect('removes variants beyond the first storage page', () => {
    const bucket = new MemoryBucket();

    return Effect.gen(function* () {
      yield* Effect.forEach(
        Array.range(0, 204),
        (index) => {
          return storeText(bucket, previewPrefix(WIRE_REF) + index, 'preview');
        },
        { discard: true },
      );
      yield* adapters(bucket).results.removePreviews(REF);
      expect(storedKeys(bucket)).toStrictEqual([]);
    });
  });

  it.effect('preserves another owner’s variants', () => {
    const bucket = new MemoryBucket();
    const other = `${previewPrefix(WIRE_REF, 'bob')}v1/gallery-480`;

    return Effect.gen(function* () {
      yield* storeText(bucket, other, 'preview');
      yield* adapters(bucket).results.removePreviews(REF);
      expect(storedKeys(bucket)).toContain(other);
    });
  });

  it.effect('preserves the original result during preview-only cleanup', () => {
    const bucket = new MemoryBucket();

    return Effect.gen(function* () {
      yield* storeText(bucket, resultKey(WIRE_REF), 'original');
      yield* storeText(bucket, `${previewPrefix(WIRE_REF)}v1/gallery-480`, 'preview');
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
      assertInstanceOf(yield* Effect.flip(adapters(bucket).generations.save(job())), StorageConflictError);
      expect(put).toHaveBeenCalledTimes(4);
    });
  });

  it.effect('can save after a transient conditional conflict', () => {
    const bucket = new MemoryBucket();
    vi.spyOn(bucket, 'put').mockResolvedValueOnce(null);

    return Effect.gen(function* () {
      expect(yield* adapters(bucket).generations.save(job())).toBe(true);
    });
  });

  it.effect('does not retry ordinary storage failures', () => {
    const bucket = new MemoryBucket();
    const put = vi.spyOn(bucket, 'put').mockRejectedValue(new Error('Storage unavailable'));

    return Effect.gen(function* () {
      assertInstanceOf(yield* Effect.flip(adapters(bucket).generations.save(job())), OperationError);
      expect(put).toHaveBeenCalledTimes(1);
    });
  });

  it.effect('does not replace a tombstone when retrying a conditional conflict', () => {
    const bucket = new MemoryBucket();
    const put = losingToDeletion(bucket);

    return Effect.gen(function* () {
      expect(yield* adapters(bucket).generations.save(job())).toBe(false);
      expect(put).toHaveBeenCalledTimes(1);
    });
  });
});

describe('Native R2 image streams', () => {
  it('passes through the original stream without wrapping it', async () => {
    const bucket = new MemoryBucket();
    await bucket.put('image', Uint8Array.of(1, 2, 3));
    const object = await r2Object(bucket, 'image');
    expect((await Effect.runPromise(asset(object)))?.body).toBe(object.body);
  });

  it('leaves the original bytes available for HTTP delivery', async () => {
    const bucket = new MemoryBucket();
    const bytes = Uint8Array.of(1, 2, 3);
    await bucket.put('image', bytes);
    const stored = await Effect.runPromise(asset(await r2Object(bucket, 'image')));
    const body = stored?.body;
    assertInstanceOf(body, ReadableStream);
    expect(new Uint8Array(await new Response(body).arrayBuffer())).toStrictEqual(bytes);
  });

  it('rejects an invalid platform body through the typed error channel', async () => {
    const bucket = new MemoryBucket();
    await bucket.put('image', Uint8Array.of(1));
    const object = await r2Object(bucket, 'image');
    await expect(Effect.runPromise(asset({ ...object, body: Uint8Array.of(1) }))).rejects.toBeInstanceOf(OperationError);
  });
});
