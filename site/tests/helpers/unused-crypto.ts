import { Effect, Layer } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';

/**
 * Web Crypto services for a credential vault whose test never reaches encryption.
 */
export const UNUSED_CRYPTO = Effect.runSync(
  Effect.gen(function* () {
    return { aead: yield* Aead.Aead, random: yield* SecureRandom.SecureRandom };
  }).pipe(Effect.provide(Aead.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto)))),
);
