import type { R2ObjectBody } from '@cloudflare/workers-types';
import { describe, expect, it, vi } from 'vite-plus/test';

import { storageAdapters } from '@/app/r2-storage';
import { Generation } from '@/features/generations/model/generation';
import { asset } from '@/shared/api/r2-asset';
import { OperationError, StorageConflictError } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';

import { MemoryBucket } from '../scripts/lib/memory-bucket';
import { run } from './helpers/effects';

const ref = new GenerationRef('draft', 'request');

const prefix = 'users/alice/previews/draft/request/';

const storedObject = async (bucket: MemoryBucket, key: string): Promise<any> => {
  return await bucket.get(key);
};

const job = () => {
  return new Generation({ draft_id: 'draft', id: 'request', status: 'Pending' });
};

const r2Object = (object: unknown) => {
  return object as R2ObjectBody;
};

describe('Scoped preview storage cleanup', () => {
  it('removes variants beyond the first storage page', async () => {
    const bucket = new MemoryBucket();
    for (let index = 0; index < 205; index++) {
      await bucket.put(prefix + index, 'preview');
    }
    await run(storageAdapters(bucket.asR2Bucket(), 'alice').results.removePreviews(ref));
    expect(bucket.objects.size).toBe(0);
  });

  it('preserves another owner’s variants', async () => {
    const bucket = new MemoryBucket();
    const other = 'users/bob/previews/draft/request/v1/gallery-480';
    await bucket.put(other, 'preview');
    await run(storageAdapters(bucket.asR2Bucket(), 'alice').results.removePreviews(ref));
    expect([...bucket.objects.keys()]).toContain(other);
  });

  it('preserves the original result during preview-only cleanup', async () => {
    const bucket = new MemoryBucket();
    const original = 'users/alice/results/draft/request';
    await bucket.put(original, 'original');
    await bucket.put(`${prefix}v1/gallery-480`, 'preview');
    await run(storageAdapters(bucket.asR2Bucket(), 'alice').results.removePreviews(ref));
    expect([...bucket.objects.keys()]).toContain(original);
  });
});

describe('Conditional generation writes', () => {
  it('bounds conditional conflicts to four attempts', async () => {
    const bucket = new MemoryBucket();
    const put = vi.spyOn(bucket, 'put').mockResolvedValue(null);
    await expect(run(storageAdapters(bucket.asR2Bucket(), 'alice').generations.save(job()))).rejects.toBeInstanceOf(StorageConflictError);
    expect(put).toHaveBeenCalledTimes(4);
  });

  it('can save after a transient conditional conflict', async () => {
    const bucket = new MemoryBucket();
    vi.spyOn(bucket, 'put').mockResolvedValueOnce(null);
    await expect(run(storageAdapters(bucket.asR2Bucket(), 'alice').generations.save(job()))).resolves.toBe(true);
  });

  it('does not retry ordinary storage failures', async () => {
    const bucket = new MemoryBucket();
    const put = vi.spyOn(bucket, 'put').mockRejectedValue(new Error('Storage unavailable'));
    await expect(run(storageAdapters(bucket.asR2Bucket(), 'alice').generations.save(job()))).rejects.toBeInstanceOf(OperationError);
    // oxlint-disable-next-line vitest/prefer-called-once -- Conflicts with prefer-called-times; the explicit count wins.
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('does not replace a tombstone when retrying a conditional conflict', async () => {
    const bucket = new MemoryBucket();
    const original = bucket.put.bind(bucket);
    const put = vi.spyOn(bucket, 'put').mockImplementation(async (key) => {
      await original(key, JSON.stringify({ draft_id: 'draft', id: 'request', status: 'Deleted' }));
      return null;
    });
    await expect(run(storageAdapters(bucket.asR2Bucket(), 'alice').generations.save(job()))).resolves.toBe(false);
    // oxlint-disable-next-line vitest/prefer-called-once -- Conflicts with prefer-called-times; the explicit count wins.
    expect(put).toHaveBeenCalledTimes(1);
  });
});

describe('Native R2 image streams', () => {
  it('passes through the original stream without wrapping it', async () => {
    const bucket = new MemoryBucket();
    await bucket.put('image', Uint8Array.of(1, 2, 3));
    const object = await storedObject(bucket, 'image');
    expect((await run(asset(r2Object(object))))?.body).toBe(object.body);
  });

  it('leaves the original bytes available for HTTP delivery', async () => {
    const bucket = new MemoryBucket();
    const bytes = Uint8Array.of(1, 2, 3);
    await bucket.put('image', bytes);
    const stored = await run(asset(r2Object(await storedObject(bucket, 'image'))));
    expect(new Uint8Array(await new Response(stored?.body as BodyInit).arrayBuffer())).toStrictEqual(bytes);
  });

  it('rejects an invalid platform body through the typed error channel', async () => {
    const bucket = new MemoryBucket();
    await bucket.put('image', Uint8Array.of(1));
    const object = await storedObject(bucket, 'image');
    object.body = Uint8Array.of(1);
    await expect(run(asset(r2Object(object)))).rejects.toBeInstanceOf(OperationError);
  });
});
