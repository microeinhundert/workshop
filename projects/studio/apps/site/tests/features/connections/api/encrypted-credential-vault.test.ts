import { assert, describe, it } from '@effect/vitest';
import { unusedCrypto } from '@microeinhundert/test-kit/shared/lib/unused-crypto.ts';
import { Effect } from 'effect';

import { EncryptedCredentialVault } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

describe('Encrypted credential vault', () => {
  it.effect('identifies a missing encryption key as a configuration failure', () => {
    return Effect.gen(function* () {
      const crypto = yield* unusedCrypto;
      const database = yield* migratedDatabase;

      const vault = new EncryptedCredentialVault(userRecords(database, OWNER), {
        crypto,
        encryptionKey: Effect.succeedNone,
      });

      const failure = yield* Effect.flip(vault.key());

      assert.instanceOf(failure, CredentialConfigurationError);
    });
  });
});
