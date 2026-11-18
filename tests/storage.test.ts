import { Effect } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { storageAdapters } from '@/app/r2-storage';
import { Generation } from '@/features/generations/model/generation';
import { asset } from '@/shared/api/r2-asset';
import { OperationError, StorageConflictError } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';

import { previewPrefix, resultKey } from './helpers/addresses.ts';
import { storedKeys } from './helpers/bucket.ts';

/**
 * Generation whose storage the tests manage.
 */
const REF = new GenerationRef('draft', 'request');

/**
 * Wire form of the managed generation.
 */
const WIRE_REF = { draft_id: 'draft', request_id: 'request' };

/**
 * Pending generation record the conditional-write tests save.
 */
const job = () => {
  return new Generation({ draft_id: 'draft', id: 'request', status: 'Pending' });
};

/**
 * Storage adapters for alice over a bucket.
 */
const adapters = (bucket: MemoryBucket) => {
  return storageAdapters(bucket.asR2Bucket(), 'alice');
};

/**
 * Stored object, untyped so tests can pass it as a platform R2 body and corrupt it.
 */
const r2Object = async (bucket: MemoryBucket, key: string): Promise<any> => {
  return await bucket.get(key);
};

/**
 * Makes every write lose to a concurrent deletion: it stores a tombstone and reports a conditional conflict.
 */
const losingToDeletion = (bucket: MemoryBucket) => {
  const write = bucket.put.bind(bucket);

  return vi.spyOn(bucket, 'put').mockImplementation(async (key) => {
    await write(key, JSON.stringify({ draft_id: 'draft', id: 'request', status: 'Deleted' }));

    return null;
  });
};

describe('Scoped preview storage cleanup', () => {
  it('removes variants beyond the first storage page', async () => {
    const bucket = new MemoryBucket();

    for (let index = 0; index < 205; index++) {
      await bucket.put(previewPrefix(WIRE_REF) + index, 'preview');
    }

    await Effect.runPromise(adapters(bucket).results.removePreviews(REF));
    expect(storedKeys(bucket)).toStrictEqual([]);
  });

  it('preserves another owner’s variants', async () => {
    const bucket = new MemoryBucket();
    const other = `${previewPrefix(WIRE_REF, 'bob')}v1/gallery-480`;
    await bucket.put(other, 'preview');
    await Effect.runPromise(adapters(bucket).results.removePreviews(REF));
    expect(storedKeys(bucket)).toContain(other);
  });

  it('preserves the original result during preview-only cleanup', async () => {
    const bucket = new MemoryBucket();
    await bucket.put(resultKey(WIRE_REF), 'original');
    await bucket.put(`${previewPrefix(WIRE_REF)}v1/gallery-480`, 'preview');
    await Effect.runPromise(adapters(bucket).results.removePreviews(REF));
    expect(storedKeys(bucket)).toContain(resultKey(WIRE_REF));
  });
});

describe('Conditional generation writes', () => {
  it('bounds conditional conflicts to four attempts', async () => {
    const bucket = new MemoryBucket();
    const put = vi.spyOn(bucket, 'put').mockResolvedValue(null);
    await expect(Effect.runPromise(adapters(bucket).generations.save(job()))).rejects.toBeInstanceOf(StorageConflictError);
    expect(put).toHaveBeenCalledTimes(4);
  });

  it('can save after a transient conditional conflict', async () => {
    const bucket = new MemoryBucket();
    vi.spyOn(bucket, 'put').mockResolvedValueOnce(null);
    await expect(Effect.runPromise(adapters(bucket).generations.save(job()))).resolves.toBe(true);
  });

  it('does not retry ordinary storage failures', async () => {
    const bucket = new MemoryBucket();
    const put = vi.spyOn(bucket, 'put').mockRejectedValue(new Error('Storage unavailable'));
    await expect(Effect.runPromise(adapters(bucket).generations.save(job()))).rejects.toBeInstanceOf(OperationError);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('does not replace a tombstone when retrying a conditional conflict', async () => {
    const bucket = new MemoryBucket();
    const put = losingToDeletion(bucket);
    await expect(Effect.runPromise(adapters(bucket).generations.save(job()))).resolves.toBe(false);
    expect(put).toHaveBeenCalledTimes(1);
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
    expect(new Uint8Array(await new Response(stored?.body as BodyInit).arrayBuffer())).toStrictEqual(bytes);
  });

  it('rejects an invalid platform body through the typed error channel', async () => {
    const bucket = new MemoryBucket();
    await bucket.put('image', Uint8Array.of(1));
    const object = await r2Object(bucket, 'image');
    object.body = Uint8Array.of(1);
    await expect(Effect.runPromise(asset(object))).rejects.toBeInstanceOf(OperationError);
  });
});
