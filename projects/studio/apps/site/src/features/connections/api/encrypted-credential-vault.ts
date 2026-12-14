import { Array, Effect, Function, Match, Option, Redacted, Schema } from 'effect';
import { Aead, type CryptoError, type SecureRandom } from 'effect/crypto';
import { Hex } from 'effect/encoding';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findOneOption } from 'effect/sql/SqlSchema';

import { requireEncryptionKey } from '#src/features/connections/api/encryption-key-guard.ts';
import type { CredentialVault } from '#src/features/connections/model/credential-vault.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type UserId, UserIdSchema } from '#src/shared/model/identifiers.ts';
import type { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';

/**
 * The provider whose key the vault keeps, naming its row among the user's credentials.
 */
const PROVIDER = 'bfl';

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
 * How a vault seals: the crypto it seals with and how to read the worker's encryption key.
 * The key is read only when a credential is sealed or opened, so a missing or malformed key fails only the
 * operations that need it, and it stays redacted until it is imported for AES-GCM.
 */
interface VaultOptions {
  readonly crypto: VaultCrypto;
  readonly encryptionKey: Effect.Effect<Option.Option<Redacted.Redacted>, CredentialConfigurationError>;
}

/**
 * The stored credential: AES-GCM ciphertext and IV, kept as Base64 text at rest.
 */
const EncryptedCredential = Schema.Struct({
  data: Schema.Uint8ArrayFromBase64,
  iv: Schema.Uint8ArrayFromBase64,
});

/**
 * Encodes a sealed credential into its Base64 row columns.
 */
const encodeEncryptedCredential = Schema.encodeEffect(EncryptedCredential);

/**
 * Picks the AES-GCM variant matching the length of the configured key bytes.
 */
const aesAlgorithm = (keyBytes: Uint8Array) => {
  return Match.value(keyBytes.length).pipe(Match.when(AES_128_KEY_BYTES, Function.constant(Aead.aes128Gcm)), Match.orElse(Function.constant(Aead.aes256Gcm)));
};

/**
 * Answers no key for a saved credential that cannot be decrypted (a tampered or foreign ciphertext, a changed worker
 * key or a corrupt stored IV), logging the reason. Invalid keys and unsupported algorithms are platform faults and stay
 * failures.
 */
const undecryptable = (reason: CryptoError.CryptoErrorReason) => {
  return Effect.logWarning('saved_credential_undecryptable').pipe(
    Effect.annotateLogs({
      reason: reason._tag,
    }),
    Effect.as(Option.none()),
  );
};

/**
 * Credential vault that stores the user's BFL key AES-GCM encrypted in their `credentials` row,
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

      const keyBytes = yield* domain(() => {
        return hexKey.pipe(Redacted.value, Hex.decode);
      }).pipe(Effect.mapError(failure));

      return yield* Aead.key(aesAlgorithm(keyBytes), keyBytes).pipe(Effect.mapError(failure));
    },
  );

  /**
   * Reads and decrypts the saved key, or returns none when the user has none or the saved one no longer decrypts (the
   * worker's encryption key changed), so either way the user is asked to connect BFL again. The key stays redacted
   * until it is placed in a provider request header.
   */
  readonly get = Effect.gen(
    {
      self: this,
    },
    function* () {
      const saved = yield* this.readSealed();

      if (Option.isNone(saved)) {
        return Option.none();
      }

      const key = yield* this.key();

      return yield* this.open(key, saved.value).pipe(
        Effect.map((plaintext) => {
          return Option.some(Redacted.make(new TextDecoder().decode(plaintext)));
        }),
        Effect.catchReasons('CryptoError', {
          DecryptionFailed: undecryptable,
          InvalidArgument: undecryptable,
        }),
        Effect.mapError(failure),
      );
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

  readonly sql: SqlClient;

  readonly userId: UserId;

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
      const row = yield* encodeEncryptedCredential(sealed).pipe(Effect.mapError(failure));

      yield* this.sql`INSERT INTO credentials ${this.sql.insert({
        ...row,
        provider: PROVIDER,
        userId: this.userId,
      })} ON CONFLICT (user_id, provider) DO UPDATE SET data = excluded.data, iv = excluded.iv`.pipe(Effect.mapError(failure));
    },
  );

  /**
   * Reads the user's sealed credential row, or none.
   */
  readonly sealedCredential = findOneOption({
    execute: (userId: typeof UserIdSchema.Encoded) => {
      return this.sql`SELECT data, iv FROM credentials WHERE user_id = ${userId} AND provider = ${PROVIDER}`;
    },
    Request: UserIdSchema,
    Result: EncryptedCredential,
  });

  /**
   * Reports whether a key is saved that still decrypts, so a key the worker can no longer read shows as not connected,
   * as every generation already treats it.
   */
  get configured() {
    return this.get.pipe(Effect.map(Option.isSome));
  }

  /**
   * Deletes the saved key and answers whether there was one.
   */
  get remove() {
    return this.sql`DELETE FROM credentials WHERE user_id = ${this.userId} AND provider = ${PROVIDER} RETURNING provider`.pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Array.isReadonlyArrayNonEmpty,
      }),
    );
  }

  /**
   * Creates a vault over the user's credential rows with the worker's encryption key.
   */
  constructor({ database, userId }: UserDatabase, { crypto, encryptionKey }: VaultOptions) {
    this.crypto = crypto;
    this.encryptionKey = encryptionKey;
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * Authenticated data that ties every ciphertext to the owning user.
   */
  additionalData() {
    return new TextEncoder().encode(this.userId);
  }

  /**
   * Decrypts a stored credential, failing with the crypto error when the ciphertext, IV or bound user do not match.
   */
  open(key: Aead.Key, sealed: typeof EncryptedCredential.Type) {
    return this.crypto.aead.decrypt(key, sealed.data, {
      aad: this.additionalData(),
      nonce: sealed.iv,
    });
  }

  /**
   * Reads the user's sealed credential, or none.
   */
  readSealed() {
    return this.sealedCredential(this.userId).pipe(Effect.mapError(failure));
  }
}
