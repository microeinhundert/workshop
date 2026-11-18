import { Effect } from 'effect';
import { requireEncryptionKey } from './credential-guards.ts';
import { encodeBase64, decodeBase64 } from '../../shared/encoding.ts';
import { CredentialSchema } from '../../domain/schemas.ts';
import { domain, io } from '../../application/effects.ts';
import type { CredentialVault } from '../../application/ports.ts';
import type { UserStorage } from './r2/user-storage.ts';
export class EncryptedCredentialVault implements CredentialVault {
  readonly storage: UserStorage;
  readonly userId: string;
  readonly encryptionKey?: string;
  constructor(
    storage: UserStorage,
    { userId, encryptionKey }: { userId: string; encryptionKey?: string },
  ) {
    this.storage = storage;
    this.userId = userId;
    this.encryptionKey = encryptionKey;
  }
  key() {
    return domain(() => requireEncryptionKey(this.encryptionKey)).pipe(
      Effect.flatMap((key) =>
        io(() =>
          crypto.subtle.importKey(
            'raw',
            Uint8Array.from(key.match(/../g) || [], (value) => parseInt(value, 16)),
            'AES-GCM',
            false,
            ['encrypt', 'decrypt'],
          ),
        ),
      ),
    );
  }
  additionalData() {
    return new TextEncoder().encode(this.userId);
  }
  configured() {
    return this.storage.read('credential', CredentialSchema).pipe(Effect.map(Boolean));
  }
  get() {
    const self = this;
    return Effect.gen(function* () {
      const saved = yield* self.storage.read('credential', CredentialSchema);
      if (!saved) return null;
      const key = yield* self.key();
      const raw = yield* io(() =>
        crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv: decodeBase64(saved.iv).slice().buffer,
            additionalData: self.additionalData(),
          },
          key,
          decodeBase64(saved.data).slice().buffer,
        ),
      );
      return new TextDecoder().decode(raw);
    });
  }
  save(value: string) {
    const self = this;
    return Effect.gen(function* () {
      const iv = yield* Effect.sync(() => crypto.getRandomValues(new Uint8Array(12))),
        key = yield* self.key();
      const raw = yield* io(() =>
        crypto.subtle.encrypt(
          { name: 'AES-GCM', iv, additionalData: self.additionalData() },
          key,
          new TextEncoder().encode(value),
        ),
      );
      yield* self.storage.write('credential', {
        iv: encodeBase64(iv),
        data: encodeBase64(new Uint8Array(raw)),
      });
    });
  }
  remove() {
    return this.storage.remove('credential');
  }
}
