import { assert, describe, it } from '@effect/vitest';
import { recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect } from 'effect';

import { generationRef } from '#tests/helpers/addresses.ts';
import { storedKeys, storeObject } from '#tests/helpers/bucket.ts';
import { ownerAdapters } from '#tests/helpers/owner-storage.ts';
import { scriptedBucket, type StoredBucket } from '#tests/helpers/scripted-bucket.ts';
import { previewPrefix, resultKey } from '#tests/helpers/storage-keys.ts';

/**
 * Generation whose previews the tests manage.
 */
const REF = generationRef('draft', 'request');

/**
 * Wire form of the managed generation.
 */
const WIRE_REF = {
  draftId: 'draft',
  requestId: 'request',
};

/**
 * Stores preview variants spanning three storage listing pages.
 */
const storeThreePagesOfPreviews = (bucket: StoredBucket) => {
  return Effect.forEach(
    Array.range(0, 204),
    (index) => {
      return storeObject(bucket, previewPrefix(WIRE_REF) + index, 'preview');
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

describe('Scoped preview storage cleanup', () => {
  it.effect('removes variants beyond the first storage page', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      yield* storeThreePagesOfPreviews(bucket);

      yield* ownerAdapters(bucket).results.removePreviews(REF);

      assert.deepStrictEqual(storedKeys(bucket), []);
    });
  });

  it.effect('deletes each listed page in one batched call', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      yield* storeThreePagesOfPreviews(bucket);

      yield* ownerAdapters(bucket).results.removePreviews(REF);

      assert.lengthOf(recordedCalls(bucket.deletes), 3);
    });
  });

  it.effect('preserves another owner’s variants', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      const other = `${previewPrefix(WIRE_REF, 'bob')}v1/gallery-480`;
      yield* storeObject(bucket, other, 'preview');

      yield* ownerAdapters(bucket).results.removePreviews(REF);

      assert.include(storedKeys(bucket), other);
    });
  });

  it.effect('preserves the original result during preview-only cleanup', () => {
    return Effect.gen(function* () {
      const bucket = scriptedBucket();
      yield* storeObject(bucket, resultKey(WIRE_REF), 'original');
      yield* storeObject(bucket, `${previewPrefix(WIRE_REF)}v1/gallery-480`, 'preview');

      yield* ownerAdapters(bucket).results.removePreviews(REF);

      assert.include(storedKeys(bucket), resultKey(WIRE_REF));
    });
  });
});
