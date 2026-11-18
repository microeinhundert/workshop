import { Effect, Layer, Match, Option, Schema } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { Hex } from 'effect/encoding';

import { requireEncryptionKey } from '@/features/connections/api/credential-guards';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain, failure } from '@/shared/lib/effects';
import type { CredentialVault } from '@/shared/model/ports';
import { CredentialSchema } from '@/shared/model/schemas';

/**
 * Storage path of the encrypted BFL key inside the user's private storage.
 */
const CREDENTIAL_PATH = 'credential';

/**
 * Nonce length of AES-GCM; the stored IV has exactly this many bytes.
 */
const IV_BYTES = 12;

/**
 * Raw length of an AES-128 key; any other configured key is used as AES-256.
 */
const AES_128_KEY_BYTES = 16;

/**
 * Authenticated encryption on Web Crypto with secure random nonces. AES-GCM output is
 * `ciphertext‖tag`, the layout stored keys have always used.
 */
const CRYPTO_LAYER = Aead.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto));

/**
 * The stored credential with its Base64 ciphertext and IV decoded to bytes.
 */
const EncryptedCredential = Schema.Struct({
  data: Schema.Uint8ArrayFromBase64,
  iv: Schema.Uint8ArrayFromBase64,
});

/**
 * Picks the AES-GCM variant matching the length of the configured key bytes.
 */
const aesAlgorithm = (keyBytes: Uint8Array) => {
  return Match.value(keyBytes.length).pipe(
    Match.when(AES_128_KEY_BYTES, () => {
      return Aead.aes128Gcm;
    }),
    Match.orElse(() => {
      return Aead.aes256Gcm;
    }),
  );
};

/**
 * Encrypts text with the key under a fresh random IV and returns the ciphertext with that IV.
 */
const seal = (key: Aead.Key, plaintext: Uint8Array, additionalData: Uint8Array) => {
  return Effect.gen(function* () {
    const aead = yield* Aead.Aead;
    const random = yield* SecureRandom.SecureRandom;
    const iv = yield* random.randomBytes(IV_BYTES);
    const data = yield* aead.encrypt(key, plaintext, { aad: additionalData, nonce: iv });

    return { data, iv };
  }).pipe(Effect.provide(CRYPTO_LAYER), Effect.mapError(failure));
};

/**
 * Decrypts a stored credential, failing when the ciphertext, IV or bound user do not match.
 */
const open = (key: Aead.Key, sealed: typeof EncryptedCredential.Type, additionalData: Uint8Array) => {
  return Effect.gen(function* () {
    const aead = yield* Aead.Aead;

    return yield* aead.decrypt(key, sealed.data, { aad: additionalData, nonce: sealed.iv });
  }).pipe(Effect.provide(CRYPTO_LAYER), Effect.mapError(failure));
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
      const saved = Option.fromNullOr(yield* this.storage.read(CREDENTIAL_PATH, EncryptedCredential));

      if (Option.isNone(saved)) {
        return null;
      }

      const key = yield* this.key();
      const plaintext = yield* open(key, saved.value, this.additionalData());

      return new TextDecoder().decode(plaintext);
    });
  }

  /**
   * Imports the configured hex encryption key, failing with a configuration error when the
   * worker has none.
   */
  key() {
    return Effect.gen({ self: this }, function* () {
      const hexKey = yield* domain(() => {
        return requireEncryptionKey(this.encryptionKey);
      });

      const keyBytes = yield* Effect.fromResult(Hex.decode(hexKey)).pipe(Effect.mapError(failure));

      return yield* Aead.key(aesAlgorithm(keyBytes), keyBytes).pipe(Effect.mapError(failure));
    });
  }

  /**
   * Deletes the saved key.
   */
  remove() {
    return this.storage.remove(CREDENTIAL_PATH);
  }

  /**
   * Encrypts the key with a fresh random IV and saves the Base64 ciphertext with that IV.
   */
  save(value: string) {
    return Effect.gen({ self: this }, function* () {
      const key = yield* this.key();
      const sealed = yield* seal(key, new TextEncoder().encode(value), this.additionalData());
      const stored = yield* Schema.encodeEffect(EncryptedCredential)(sealed).pipe(Effect.mapError(failure));
      yield* this.storage.write(CREDENTIAL_PATH, stored);
    });
  }
}
