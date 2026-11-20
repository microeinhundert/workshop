import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Array, ConfigProvider, Context, DateTime, Effect, Redacted } from 'effect';
import { expect, vi } from 'vite-plus/test';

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
 * Makes every write lose to a concurrent deletion: it stores a tombstone and reports a conditional conflict.
 */
const losingToDeletion = (bucket: MemoryBucket) => {
  const write = bucket.put.bind(bucket);

  return vi.spyOn(bucket, 'put').mockImplementation((key) => {
    return Effect.runPromise(
      Effect.gen(function* () {
        const tombstone = yield* encodeJson({ created: '2026-01-01T00:00:00.000Z', draftId: 'draft', requestId: 'request', resolution: '2k', status: 'Deleted' });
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

describe('User data credential configuration', () => {
  it.effect('fails saving a credential on a malformed key with a configuration failure', () => {
    return Effect.gen(function* () {
      const vault = yield* vaultWithKey('abc');
      const failure = yield* Effect.flip(vault.save(Redacted.make('bfl-key')));
      assertInstanceOf(failure, CredentialConfigurationError);
    });
  });
});
