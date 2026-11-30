import { Effect } from 'effect';
import { SecureRandom, WebCrypto } from 'effect/crypto';

import { newId, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Options of {@link freshId}: the id schema that brands the fresh id.
 */
interface FreshIdOptions<Id> {
  readonly make: (uuid: string) => Id;
}

/**
 * A fresh id of the kind its schema brands, from the platform's Web Crypto read from its Effect reference, since
 * Effect UI commands run without a runtime that provides the `SecureRandom` service.
 */
export const freshId = Effect.fnUntraced(function* <Id>(schema: FreshIdOptions<Id>) {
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
