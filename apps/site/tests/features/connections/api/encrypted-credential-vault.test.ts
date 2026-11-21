import { assert, describe, it } from '@effect/vitest';
import { UserStorage } from '@studio/shared/api/r2-user-storage.ts';
import { CredentialConfigurationError } from '@studio/shared/model/studio-failures.ts';
import { MemoryBucket } from '@studio/shared/testing/memory-bucket.ts';
import { unusedCrypto } from '@studio/test-kit/unused-crypto.ts';
import { Effect } from 'effect';

import { EncryptedCredentialVault } from '#src/features/connections/api/encrypted-credential-vault.ts';

describe('Encrypted credential vault', () => {
  it.effect('identifies a missing encryption key as a configuration failure', () => {
    return Effect.gen(function* () {
      const crypto = yield* unusedCrypto;
      const vault = new EncryptedCredentialVault(new UserStorage(new MemoryBucket(), 'alice'), { crypto, encryptionKey: Effect.succeedNone, userId: 'alice' });

      const failure = yield* Effect.flip(vault.key());

      assert.instanceOf(failure, CredentialConfigurationError);
    });
  });
});
