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
