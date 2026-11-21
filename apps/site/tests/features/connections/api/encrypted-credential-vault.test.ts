import { assert, describe, it } from '@effect/vitest';
import { unusedCrypto } from '@studio/test-kit/unused-crypto.ts';
import { Effect } from 'effect';

import { EncryptedCredentialVault } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';
import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';

describe('Encrypted credential vault', () => {
  it.effect('identifies a missing encryption key as a configuration failure', () => {
    return Effect.gen(function* () {
      const crypto = yield* unusedCrypto;

      const vault = new EncryptedCredentialVault(new UserStorage(new MemoryBucket(), 'alice'), {
        crypto,
        encryptionKey: Effect.succeedNone,
        userId: 'alice',
      });

      const failure = yield* Effect.flip(vault.key());

      assert.instanceOf(failure, CredentialConfigurationError);
    });
  });
});
