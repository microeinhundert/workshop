import { Effect, FileSystem, Path, Schema } from 'effect';
import { type CryptoError, Signature } from 'effect/crypto';
import { Base64 } from 'effect/encoding';

import { refused } from '#src/features/version-list/model/signing-failures.ts';

/**
 * The mode of the file that holds a private key: its owner alone reads and writes it.
 */
const PRIVATE_MODE = 0o600;

/**
 * Reads the bytes of a key from the text of a key file, whose line break at the end is not part of it.
 */
const decodeKey = Schema.decodeEffect(Schema.Trim.pipe(Schema.decodeTo(Schema.Uint8ArrayFromBase64)));

/**
 * Makes an Ed25519 key pair, writes the private key into a new file that only its owner reads, and gives the public key
 * as text. A file that exists already is never written over, since the key in it may be the one the published apps
 * trust.
 */
export const createSigningKey = Effect.fn('createSigningKey')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const signature = yield* Signature.Signature;
  const { privateKey, publicKey } = yield* signature.generateKeyPair(Signature.ed25519);
  const privateBytes = yield* Signature.toBytes(privateKey);
  const publicBytes = yield* Signature.toBytes(publicKey);

  yield* fileSystem
    .writeFileString(file, `${Base64.encode(privateBytes)}\n`, {
      flag: 'wx',
      mode: PRIVATE_MODE,
    })
    .pipe(
      Effect.catchReasons('PlatformError', {
        AlreadyExists: (reason) => {
          return Effect.fail(refused(`${file} exists already. Name a file that does not, so that no key is lost`)(reason));
        },
        NotFound: (reason) => {
          return Effect.fail(refused(`${path.dirname(file)} does not exist. Make the folder first, or name a file in one that does`)(reason));
        },
      }),
    );

  return Base64.encode(publicBytes);
});

/**
 * The refusal of a file that holds no private key. Of what was wrong it keeps the kind alone, since the error may quote
 * the file, which may hold a key all the same.
 */
const refusedKey = (file: string) => {
  return ({ _tag }: CryptoError.CryptoError | Schema.SchemaError) => {
    return refused(`${file} holds no signing key (${_tag})`)(undefined);
  };
};

/**
 * A key that signs lists. It is told of by its public key alone.
 */
export interface SigningKey {
  readonly privateKey: Signature.PrivateKey;
  readonly publicKey: Uint8Array;
}

/**
 * The key pair of the private key a file holds.
 */
export const readSigningKey = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const signature = yield* Signature.Signature;
  const text = yield* fileSystem.readFileString(file);
  const bytes = yield* Effect.mapError(decodeKey(text), refusedKey(file));
  const privateKey = yield* Effect.mapError(Signature.privateKey(Signature.ed25519, bytes), refusedKey(file));
  const publicKey = yield* signature.publicKeyOf(privateKey);

  const signingKey: SigningKey = {
    privateKey,
    publicKey: yield* Signature.toBytes(publicKey),
  };

  return signingKey;
});
