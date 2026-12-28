import { Schema } from 'effect';

/**
 * How many bytes an Ed25519 public key has.
 */
const KEY_BYTES = 32;

/**
 * An Ed25519 public key, as text in Base64, which is also what a key is called wherever one is named. A key of another
 * length would only be found out by a signature that never holds.
 */
export const PublicKey = Schema.Uint8ArrayFromBase64.check(
  Schema.makeFilter(({ length }) => {
    return length === KEY_BYTES || 'an Ed25519 public key, as create-key prints it';
  }),
);
