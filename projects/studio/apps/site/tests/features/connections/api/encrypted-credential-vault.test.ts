import { assert, describe, it } from '@effect/vitest';
import { unusedCrypto } from '@microeinhundert/test-kit';
import { Effect, Option, Redacted, String } from 'effect';
import { CryptoError } from 'effect/crypto';

import { EncryptedCredentialVault, type VaultCrypto } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * Crypto whose decryption fails with the given reason, over a vault that sealed with the real one.
 */
const failingToDecrypt = (crypto: VaultCrypto, reason: CryptoError.CryptoErrorReason): VaultCrypto => {
  return {
    ...crypto,
    aead: {
      ...crypto.aead,
      decrypt: () => {
        return Effect.fail(
          new CryptoError.CryptoError({
            method: 'decrypt',
            module: 'Aead',
            reason,
          }),
        );
      },
    },
  };
};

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

  it.effect('answers whether removing found a saved key', () => {
    return Effect.gen(function* () {
      const crypto = yield* unusedCrypto;
      const database = yield* migratedDatabase;

      const vault = new EncryptedCredentialVault(userRecords(database, OWNER), {
        crypto,
        encryptionKey: Effect.succeedSome(Redacted.make(String.repeat('0', 16 * 2))),
      });

      yield* vault.save(Redacted.make('bfl-key'));

      const first = yield* vault.remove;
      const second = yield* vault.remove;

      assert.deepStrictEqual([first, second], [true, false]);
    });
  });

  it.effect('reports a saved key as connected only while it decrypts', () => {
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

      const readable = yield* vaultWith('0').configured;
      const unreadable = yield* vaultWith('1').configured;

      assert.isTrue(readable);
      assert.isFalse(unreadable);
    });
  });

  it.effect('reads a saved key whose stored IV is corrupt as no key', () => {
    return Effect.gen(function* () {
      const crypto = yield* unusedCrypto;
      const database = yield* migratedDatabase;

      const vault = new EncryptedCredentialVault(userRecords(database, OWNER), {
        crypto: failingToDecrypt(
          crypto,
          new CryptoError.InvalidArgument({
            description: 'Wrong nonce length',
          }),
        ),
        encryptionKey: Effect.succeedSome(Redacted.make(String.repeat('0', 16 * 2))),
      });

      yield* vault.save(Redacted.make('bfl-key'));

      const saved = yield* vault.get;

      assert.isTrue(Option.isNone(saved));
    });
  });

  it.effect('fails a read whose decryption is unsupported or has an invalid key instead of asking to reconnect', () => {
    return Effect.gen(function* () {
      const crypto = yield* unusedCrypto;
      const database = yield* migratedDatabase;

      const vault = new EncryptedCredentialVault(userRecords(database, OWNER), {
        crypto: failingToDecrypt(
          crypto,
          new CryptoError.Unsupported({
            description: 'No AES-GCM here',
          }),
        ),
        encryptionKey: Effect.succeedSome(Redacted.make(String.repeat('0', 16 * 2))),
      });

      yield* vault.save(Redacted.make('bfl-key'));

      yield* Effect.flip(vault.get);
    });
  });
});
