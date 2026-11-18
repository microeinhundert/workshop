import { asset } from '../worker/adapters/outbound/r2/asset.ts';
import { Generation } from '../worker/domain/generation.ts';
import { StorageConflictError, OperationError } from '../worker/application/errors.ts';
import { run } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { storageAdapters } from '../worker/adapters/outbound/r2-storage.ts';
import { GenerationRef } from '../worker/domain/identity.ts';
import { MemoryBucket } from '../scripts/lib/memory-bucket.mjs';

const ref = new GenerationRef('draft', 'request');
const prefix = 'users/alice/previews/draft/request/';

describe('Scoped preview storage cleanup', () => {
  it('removes variants beyond the first storage page', async () => {
    const bucket = new MemoryBucket();
    for (let i = 0; i < 205; i++) await bucket.put(prefix + i, 'preview');
    await run(storageAdapters(bucket, 'alice').results.removePreviews(ref));
    assert.equal(bucket.map.size, 0);
  });

  it('preserves another owner’s variants', async () => {
    const bucket = new MemoryBucket();
    const other = 'users/bob/previews/draft/request/v1/gallery-480';
    await bucket.put(other, 'preview');
    await run(storageAdapters(bucket, 'alice').results.removePreviews(ref));
    assert.equal(bucket.map.has(other), true);
  });

  it('preserves the original result during preview-only cleanup', async () => {
    const bucket = new MemoryBucket();
    const original = 'users/alice/results/draft/request';
    await bucket.put(original, 'original');
    await bucket.put(prefix + 'v1/gallery-480', 'preview');
    await run(storageAdapters(bucket, 'alice').results.removePreviews(ref));
    assert.equal(bucket.map.has(original), true);
  });
});

describe('Conditional generation writes', () => {
  const job = () =>
    new Generation({ id: 'request', draft_id: 'draft', status: 'Pending' });
  it('bounds conditional conflicts to four attempts', async (t) => {
    const bucket = new MemoryBucket();
    const put = t.mock.method(bucket, 'put', async () => null);
    await assert.rejects(
      run(storageAdapters(bucket, 'alice').generations.save(job())),
      StorageConflictError,
    );
    assert.equal(put.mock.callCount(), 4);
  });
  it('can save after a transient conditional conflict', async (t) => {
    const bucket = new MemoryBucket();
    const original = bucket.put.bind(bucket);
    let writes = 0;
    t.mock.method(bucket, 'put', (...args) =>
      ++writes === 1 ? Promise.resolve(null) : original(...args),
    );
    assert.equal(
      await run(storageAdapters(bucket, 'alice').generations.save(job())),
      true,
    );
  });
  it('does not retry ordinary storage failures', async (t) => {
    const bucket = new MemoryBucket();
    const put = t.mock.method(bucket, 'put', async () => {
      throw new Error('Storage unavailable');
    });
    await assert.rejects(
      run(storageAdapters(bucket, 'alice').generations.save(job())),
      OperationError,
    );
    assert.equal(put.mock.callCount(), 1);
  });
  it('does not replace a tombstone when retrying a conditional conflict', async (t) => {
    const bucket = new MemoryBucket();
    const original = bucket.put.bind(bucket);
    const put = t.mock.method(bucket, 'put', async (key) => {
      await original(
        key,
        JSON.stringify({ id: 'request', draft_id: 'draft', status: 'Deleted' }),
      );
      return null;
    });
    assert.equal(
      await run(storageAdapters(bucket, 'alice').generations.save(job())),
      false,
    );
    assert.equal(put.mock.callCount(), 1);
  });
});

describe('Native R2 image streams', () => {
  it('passes through the original stream without wrapping it', async () => {
    const bucket = new MemoryBucket();
    await bucket.put('image', Uint8Array.of(1, 2, 3));
    const object = await bucket.get('image');
    assert.equal((await run(asset(object))).body, object.body);
  });
  it('leaves the original bytes available for HTTP delivery', async () => {
    const bucket = new MemoryBucket();
    const bytes = Uint8Array.of(1, 2, 3);
    await bucket.put('image', bytes);
    const stored = await run(asset(await bucket.get('image')));
    assert.deepEqual(
      new Uint8Array(await new Response(stored.body).arrayBuffer()),
      bytes,
    );
  });
  it('rejects an invalid platform body through the typed error channel', async () => {
    const bucket = new MemoryBucket();
    await bucket.put('image', Uint8Array.of(1));
    const object = await bucket.get('image');
    object.body = Uint8Array.of(1);
    await assert.rejects(run(asset(object)), OperationError);
  });
});
