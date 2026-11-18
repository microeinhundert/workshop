import { SecureRandom } from 'effect/crypto';

/**
 * Cryptographically secure random source backed by the platform's Web Crypto `getRandomValues`.
 */
const SECURE_RANDOM = SecureRandom.make(SecureRandom.randomBytesUnsafe);

/**
 * A fresh random UUIDv4 on every run, used for record ids, CSP nonces and defect report ids.
 */
export const randomUuid = SECURE_RANDOM.uuidV4();
