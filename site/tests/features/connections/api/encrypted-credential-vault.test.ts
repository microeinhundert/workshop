import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { unusedCrypto } from '#tests/helpers/unused-crypto.ts';
import { EncryptedCredentialVault } from '@/features/connections/api/encrypted-credential-vault';
import { UserStorage } from '@/shared/api/r2-user-storage';
import { CredentialConfigurationError } from '@/shared/model/studio-failures';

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
