import { Effect, Function, Match, Option, Redacted, Schema } from 'effect';
import { Aead, type SecureRandom } from 'effect/crypto';
import { Hex } from 'effect/encoding';

import { requireEncryptionKey } from '#src/features/connections/api/encryption-key-guard.ts';
import type { CredentialVault } from '#src/features/connections/model/credential-vault.ts';
import type { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { storedRecord } from '#src/shared/api/stored-record.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import type { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';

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
 * The crypto services a vault seals keys with: authenticated encryption and secure random nonces.
 * AES-GCM output is `ciphertext‖tag`, the layout stored keys have always used.
 */
export interface VaultCrypto {
  readonly aead: Aead.Aead['Service'];
  readonly random: SecureRandom.SecureRandom['Service'];
}

/**
 * How a vault is bound: the crypto it seals with, the owning user, and how to read the worker's encryption key.
 * The key is read only when a credential is sealed or opened, so a missing or malformed key fails only the
 * operations that need it, and it stays redacted until it is imported for AES-GCM.
 */
interface VaultOptions {
  readonly crypto: VaultCrypto;
  readonly encryptionKey: Effect.Effect<Option.Option<Redacted.Redacted>, CredentialConfigurationError>;
  readonly userId: string;
}

/**
 * The stored credential: AES-GCM ciphertext and IV, kept as Base64 text at rest.
 */
const EncryptedCredential = Schema.Struct({
  data: Schema.Uint8ArrayFromBase64,
  iv: Schema.Uint8ArrayFromBase64,
});

/**
 * A sealed credential as its stored JSON record.
 */
const CREDENTIAL_RECORD = storedRecord(EncryptedCredential);

/**
 * Picks the AES-GCM variant matching the length of the configured key bytes.
 */
const aesAlgorithm = (keyBytes: Uint8Array) => {
  return Match.value(keyBytes.length).pipe(Match.when(AES_128_KEY_BYTES, Function.constant(Aead.aes128Gcm)), Match.orElse(Function.constant(Aead.aes256Gcm)));
};

/**
 * Credential vault that stores the user's BFL key AES-GCM encrypted in their storage,
 * bound to the user id so a ciphertext cannot be replayed for another user.
 */
export class EncryptedCredentialVault implements CredentialVault {
  readonly crypto: VaultCrypto;

  readonly encryptionKey: VaultOptions['encryptionKey'];

  /**
   * Reads and imports the configured hex encryption key, failing with a configuration error when the
   * worker has none or it is malformed.
   */
  readonly key = Effect.fn('CredentialVault.key')(
    {
      self: this,
    },
    function* () {
      const configured = yield* this.encryptionKey;

      const hexKey = yield* domain(() => {
        return requireEncryptionKey(configured);
      });

      const keyBytes = yield* Effect.fromResult(Hex.decode(Redacted.value(hexKey))).pipe(Effect.mapError(failure));

      return yield* Aead.key(aesAlgorithm(keyBytes), keyBytes).pipe(Effect.mapError(failure));
    },
  );

  readonly storage: UserStorage;

  /**
   * Reads and decrypts the saved key, or returns none when the user has none. The key stays redacted until it is
   * placed in a provider request header.
   */
  readonly get = Effect.gen(
    {
      self: this,
    },
    function* () {
      const saved = yield* this.storage.read(CREDENTIAL_PATH, CREDENTIAL_RECORD);

      if (Option.isNone(saved)) {
        return Option.none();
      }

      const key = yield* this.key();
      const plaintext = yield* this.open(key, saved.value);

      return Option.some(Redacted.make(new TextDecoder().decode(plaintext)));
    },
  );

  /**
   * Encrypts text with the key under a fresh random IV and returns the ciphertext with that IV.
   */
  readonly seal = Effect.fn('CredentialVault.seal')(
    {
      self: this,
    },
    function* (key: Aead.Key, plaintext: Uint8Array) {
      const iv = yield* this.crypto.random.randomBytes(IV_BYTES);

      const data = yield* this.crypto.aead.encrypt(key, plaintext, {
        aad: this.additionalData(),
        nonce: iv,
      });

      return {
        data,
        iv,
      };
    },
    Effect.mapError(failure),
  );

  /**
   * Encrypts the key with a fresh random IV and saves the Base64 ciphertext with that IV.
   */
  readonly save = Effect.fn('CredentialVault.save')(
    {
      self: this,
    },
    function* (value: Redacted.Redacted) {
      const key = yield* this.key();
      const sealed = yield* this.seal(key, new TextEncoder().encode(Redacted.value(value)));
      yield* this.storage.write({
        path: CREDENTIAL_PATH,
        record: CREDENTIAL_RECORD,
        value: sealed,
      });
    },
  );

  readonly userId: string;

  /**
   * Reports whether an encrypted key is saved, without decrypting it.
   */
  get configured() {
    return this.storage.read(CREDENTIAL_PATH, CREDENTIAL_RECORD).pipe(Effect.map(Option.isSome));
  }

  /**
   * Deletes the saved key.
   */
  get remove() {
    return this.storage.remove(CREDENTIAL_PATH);
  }

  /**
   * Creates a vault over the user's storage with the worker's encryption key.
   */
  constructor(storage: UserStorage, { crypto, encryptionKey, userId }: VaultOptions) {
    this.crypto = crypto;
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
   * Decrypts a stored credential, failing when the ciphertext, IV or bound user do not match.
   */
  open(key: Aead.Key, sealed: typeof EncryptedCredential.Type) {
    return this.crypto.aead
      .decrypt(key, sealed.data, {
        aad: this.additionalData(),
        nonce: sealed.iv,
      })
      .pipe(Effect.mapError(failure));
  }
}
