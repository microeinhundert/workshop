import { assert, describe, it, vi } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Array, ConfigProvider, Context, DateTime, Effect, Redacted } from 'effect';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { storedKeys, storeObject } from '#tests/helpers/bucket.ts';
import { previewPrefix, resultKey } from '#tests/helpers/storage-keys.ts';
import { UNUSED_CRYPTO } from '#tests/helpers/unused-crypto.ts';
import { encodeJson } from '#tests/helpers/wire.ts';
import { r2UserData, storageAdapters } from '@/app/r2-user-data';
import { Credentials } from '@/features/connections/model/credential-vault';
import { Generation } from '@/features/generations/model/generation';
import { SaveOutcomeSchema, WRITTEN } from '@/features/generations/model/save-outcome';
import { CredentialConfigurationError, OperationError, StorageConflictError } from '@/shared/model/studio-failures';

/**
 * Generation whose storage the tests manage.
 */
const REF = generationRef('draft', 'request');

/**
 * Wire form of the managed generation.
 */
const WIRE_REF = { draftId: 'draft', requestId: 'request' };

/**
 * Pending generation record the conditional-write tests save.
 */
const job = () => {
  return Generation.make({ ...REF, created: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'), resolution: '2k', status: 'Pending' });
};

/**
 * Storage adapters for alice over a bucket.
 */
const adapters = (bucket: MemoryBucket) => {
  return storageAdapters(bucket, 'alice');
};

/**
 * The stored form of the managed generation after a concurrent deletion.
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

/**
 * Stores preview variants spanning three storage listing pages. spanning three storage listing pages.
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

/**
 * The credential vault a request opens for alice on Worker bindings whose credential key is the given value.
 */
const vaultWithKey = Effect.fn('vaultWithKey')(function* (key: string) {
  const bindings = { BUCKET: new MemoryBucket(), CREDENTIAL_ENCRYPTION_KEY: key };

  const ports = yield* r2UserData(UNUSED_CRYPTO, bindings)
    .open('alice')
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(bindings)));

  return Context.get(ports, Credentials);
});

describe('Scoped preview storage cleanup', () => {
  it.effect('removes variants beyond the first storage page', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeThreePagesOfPreviews(bucket);

      yield* adapters(bucket).results.removePreviews(REF);

      assert.deepStrictEqual(storedKeys(bucket), []);
    });
  });

  it.effect('deletes each listed page in one batched call', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const deletion = vi.spyOn(bucket, 'delete');
      yield* storeThreePagesOfPreviews(bucket);

      yield* adapters(bucket).results.removePreviews(REF);

      assert.lengthOf(deletion.mock.calls, 3);
    });
  });

  it.effect('preserves another owner’s variants', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const other = `${previewPrefix(WIRE_REF, 'bob')}v1/gallery-480`;
      yield* storeObject(bucket, other, 'preview');

      yield* adapters(bucket).results.removePreviews(REF);

      assert.include(storedKeys(bucket), other);
    });
  });

  it.effect('preserves the original result during preview-only cleanup', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeObject(bucket, resultKey(WIRE_REF), 'original');
      yield* storeObject(bucket, `${previewPrefix(WIRE_REF)}v1/gallery-480`, 'preview');

      yield* adapters(bucket).results.removePreviews(REF);

      assert.include(storedKeys(bucket), resultKey(WIRE_REF));
    });
  });
});

describe('Conditional generation writes', () => {
  it.effect('bounds conditional conflicts to four attempts', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const put = vi.spyOn(bucket, 'put').mockResolvedValue(null);

      const failure = yield* Effect.flip(adapters(bucket).generations.save(job()));

      assertInstanceOf(failure, StorageConflictError);
      assert.lengthOf(put.mock.calls, 4);
    });
  });

  it.effect('can save after a transient conditional conflict', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      vi.spyOn(bucket, 'put').mockResolvedValueOnce(null);

      const outcome = yield* adapters(bucket).generations.save(job());

      assert.deepStrictEqual(outcome, WRITTEN);
    });
  });

  it.effect('does not retry ordinary storage failures', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const put = vi.spyOn(bucket, 'put').mockRejectedValue(new Error('Storage unavailable'));

      const failure = yield* Effect.flip(adapters(bucket).generations.save(job()));

      assertInstanceOf(failure, OperationError);
      assert.lengthOf(put.mock.calls, 1);
    });
  });

  it.effect('does not replace a tombstone when retrying a conditional conflict', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const tombstone = yield* TOMBSTONE;
      const put = losingToDeletion(bucket, tombstone);

      const outcome = yield* adapters(bucket).generations.save(job());

      assert.isTrue(SaveOutcomeSchema.guards.Deleted(outcome));
      assert.lengthOf(put.mock.calls, 1);
    });
  });
});

describe('User data credential configuration', () => {
  it.effect('fails saving a credential on a malformed key with a configuration failure', () => {
    return Effect.gen(function* () {
      const vault = yield* vaultWithKey('abc');

      const failure = yield* Effect.flip(vault.save(Redacted.make('bfl-key')));

      assertInstanceOf(failure, CredentialConfigurationError);
    });
  });
});
