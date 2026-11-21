import { Context, Effect, Layer } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';

/**
 * Web Crypto services for a credential vault whose test never reaches encryption, built in the calling test's scope.
 */
export const unusedCrypto = Effect.gen(function* () {
  const services = yield* Layer.build(Aead.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto)));

  return {
    aead: Context.get(services, Aead.Aead),
    random: Context.get(services, SecureRandom.SecureRandom),
  };
});
