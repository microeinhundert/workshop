import { SecureRandom } from 'effect/crypto';

/**
 * Cryptographically secure random source backed by the platform's Web Crypto `getRandomValues`.
 */
const SECURE_RANDOM = SecureRandom.make(SecureRandom.randomBytesUnsafe);

/**
 * A fresh random UUIDv4 on every run, naming a reported defect where the request services cannot be read.
 */
export const randomUuid = SECURE_RANDOM.uuidV4();
