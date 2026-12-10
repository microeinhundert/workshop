import { Effect } from 'effect';
import { SecureRandom, WebCrypto } from 'effect/crypto';

import { type IdMaker, newId, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A fresh id of the kind an id schema brands (`IdMaker`), from the platform's Web Crypto read from its Effect
 * reference, since Effect UI commands run without a runtime that provides the `SecureRandom` service. An issuing
 * component mints it once per intent, keeps it in its Model and sends it with every retry.
 */
export const freshId = Effect.fnUntraced(function* <Id>(schema: IdMaker<Id>) {
  const webCrypto = yield* WebCrypto.WebCrypto;

  const random = SecureRandom.make((size) => {
    return webCrypto.getRandomValues(new Uint8Array(size));
  });

  return yield* newId(schema, random);
});

/**
 * A fresh request ID from the platform's Web Crypto ({@link freshId}).
 */
export const freshRequestId = freshId(RequestIdSchema);
