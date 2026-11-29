import { Effect } from 'effect';
import { SecureRandom, WebCrypto } from 'effect/crypto';

import { newId, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A fresh request ID from the platform's Web Crypto, read from its Effect reference, since Effect UI commands run
 * without a runtime that provides the `SecureRandom` service.
 */
export const freshRequestId = Effect.gen(function* () {
  const webCrypto = yield* WebCrypto.WebCrypto;

  const random = SecureRandom.make((size) => {
    return webCrypto.getRandomValues(new Uint8Array(size));
  });

  return yield* newId(RequestIdSchema, random);
});
