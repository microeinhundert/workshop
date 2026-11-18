import { Effect } from 'effect';

import { requireEncryptionKey } from '@/features/connections/api/credential-guards';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain, io } from '@/shared/lib/effects';
import { decodeBase64, encodeBase64 } from '@/shared/lib/encoding';
import type { CredentialVault } from '@/shared/model/ports';
import { CredentialSchema } from '@/shared/model/schemas';

/**
 * Storage path of the encrypted BFL key inside the user's private storage.
 */
const CREDENTIAL_PATH = 'credential';

/**
 * Authenticated cipher used for the stored key; it detects tampering on decryption.
 */
const CIPHER = 'AES-GCM';

/**
 * Initialization vector length recommended for AES-GCM.
 */
const IV_BYTES = 12;

/**
 * Decodes the configured hex encryption key into raw key bytes for Web Crypto.
 */
const parseHexKey = (hexKey: string) => {
  const bytePairs = hexKey.match(/../gu) ?? [];

  return Uint8Array.from(bytePairs, (bytePair) => {
    return Number.parseInt(bytePair, 16);
  });
};

/**
 * Copies bytes into a standalone ArrayBuffer, because Web Crypto rejects views that
 * share a larger or resizable buffer.
 */
const copyBuffer = (bytes: Uint8Array) => {
  return new Uint8Array(bytes).buffer;
};

/**
 * Credential vault that stores the user's BFL key AES-GCM encrypted in their storage,
 * bound to the user id so a ciphertext cannot be replayed for another user.
 */
export class EncryptedCredentialVault implements CredentialVault {
  readonly encryptionKey?: string;
  readonly storage: UserStorage;
  readonly userId: string;

  /**
   * Creates a vault over the user's storage with the worker's encryption key.
   */
  constructor(storage: UserStorage, { encryptionKey, userId }: { encryptionKey?: string; userId: string }) {
    this.encryptionKey = encryptionKey;
    this.storage = storage;
    this.userId = userId;
  }

  /**
   * Authenticated data that ties every ciphertext to the owning user.
   */
  additionalData() {
    return new TextEncoder().encode(this.userId);
  }

  /**
   * Reports whether an encrypted key is saved, without decrypting it.
   */
  configured() {
    return Effect.gen({ self: this }, function* () {
      const saved = yield* this.storage.read(CREDENTIAL_PATH, CredentialSchema);

      return saved !== null;
    });
  }

  /**
   * Reads and decrypts the saved key, or returns null when the user has none.
   */
  get() {
    return Effect.gen({ self: this }, function* () {
      const saved = yield* this.storage.read(CREDENTIAL_PATH, CredentialSchema);

      if (saved === null) {
        return null;
      }

      const key = yield* this.key();
      const algorithm = { additionalData: this.additionalData(), iv: copyBuffer(decodeBase64(saved.iv)), name: CIPHER };

      const plaintext = yield* io(async () => {
        const decrypted = await crypto.subtle.decrypt(algorithm, key, copyBuffer(decodeBase64(saved.data)));

        return decrypted;
      });

      return new TextDecoder().decode(plaintext);
    });
  }

  /**
   * Imports the configured encryption key, failing with a configuration error when the
   * worker has none.
   */
  key() {
    return Effect.gen({ self: this }, function* () {
      const hexKey = yield* domain(() => {
        return requireEncryptionKey(this.encryptionKey);
      });

      return yield* io(async () => {
        const cryptoKey = await crypto.subtle.importKey('raw', parseHexKey(hexKey), CIPHER, false, ['encrypt', 'decrypt']);

        return cryptoKey;
      });
    });
  }

  /**
   * Deletes the saved key.
   */
  remove() {
    return this.storage.remove(CREDENTIAL_PATH);
  }

  /**
   * Encrypts the key with a fresh random IV and saves the ciphertext with that IV.
   */
  save(value: string) {
    return Effect.gen({ self: this }, function* () {
      const iv = yield* Effect.sync(() => {
        return crypto.getRandomValues(new Uint8Array(IV_BYTES));
      });

      const key = yield* this.key();
      const algorithm = { additionalData: this.additionalData(), iv, name: CIPHER };

      const ciphertext = yield* io(async () => {
        const encrypted = await crypto.subtle.encrypt(algorithm, key, new TextEncoder().encode(value));

        return encrypted;
      });

      yield* this.storage.write(CREDENTIAL_PATH, { data: encodeBase64(new Uint8Array(ciphertext)), iv: encodeBase64(iv) });
    });
  }
}
