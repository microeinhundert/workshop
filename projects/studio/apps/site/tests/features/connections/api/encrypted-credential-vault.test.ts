import { assert, describe, it } from '@effect/vitest';
import { unusedCrypto } from '@microeinhundert/test-kit/shared/lib/unused-crypto.ts';
import { Effect, Option, Redacted, String } from 'effect';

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

  it.effect('reads a saved key that no longer decrypts as no key, so the user is asked to reconnect', () => {
    return Effect.gen(function* () {
      const crypto = yield* unusedCrypto;
      const database = yield* migratedDatabase;

      /**
       * The vault of the owner, sealing with a key of the given hex digit.
       */
      const vaultWith = (digit: string) => {
        return new EncryptedCredentialVault(userRecords(database, OWNER), {
          crypto,
          encryptionKey: Effect.succeedSome(Redacted.make(String.repeat(digit, 16 * 2))),
        });
      };

      yield* vaultWith('0').save(Redacted.make('bfl-key'));

      const saved = yield* vaultWith('1').get;

      assert.isTrue(Option.isNone(saved));
    });
  });
});
