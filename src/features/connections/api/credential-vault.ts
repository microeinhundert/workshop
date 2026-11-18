import { Effect } from 'effect';

import { requireEncryptionKey } from '@/features/connections/api/credential-guards';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain, io } from '@/shared/lib/effects';
import { decodeBase64, encodeBase64 } from '@/shared/lib/encoding';
import type { CredentialVault } from '@/shared/model/ports';
import { CredentialSchema } from '@/shared/model/schemas';

const CREDENTIAL_PATH = 'credential';

const CIPHER = 'AES-GCM';

const IV_BYTES = 12;

const parseHexKey = (hexKey: string) => {
  const bytePairs = hexKey.match(/../gu) ?? [];
  return Uint8Array.from(bytePairs, (bytePair) => {
    return Number.parseInt(bytePair, 16);
  });
};

const copyBuffer = (bytes: Uint8Array) => {
  return new Uint8Array(bytes).buffer;
};

export class EncryptedCredentialVault implements CredentialVault {
  readonly encryptionKey?: string;
  readonly storage: UserStorage;
  readonly userId: string;

  constructor(storage: UserStorage, { encryptionKey, userId }: { encryptionKey?: string; userId: string }) {
    this.encryptionKey = encryptionKey;
    this.storage = storage;
    this.userId = userId;
  }

  additionalData() {
    return new TextEncoder().encode(this.userId);
  }

  configured() {
    return Effect.gen({ self: this }, function* () {
      const saved = yield* this.storage.read(CREDENTIAL_PATH, CredentialSchema);
      return saved !== null;
    });
  }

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

  remove() {
    return this.storage.remove(CREDENTIAL_PATH);
  }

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
