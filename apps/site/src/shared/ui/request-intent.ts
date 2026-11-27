import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import { Effect, MutableRef, Option } from 'effect';
import { SecureRandom, WebCrypto } from 'effect/crypto';

import { newId, type RequestId, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A component's request intent, as {@link useRequestIntent} returns it.
 */
export interface RequestIntent {
  readonly requestId: Effect.Effect<RequestId>;
  readonly settle: ComponentProgram;
}

/**
 * A fresh request ID from the platform's Web Crypto, read from its Effect reference, since component programs and
 * Effect UI commands run without a runtime that provides the `SecureRandom` service.
 */
export const freshRequestId = Effect.gen(function* () {
  const crypto = yield* WebCrypto.WebCrypto;

  const random = SecureRandom.make((size) => {
    return crypto.getRandomValues(new Uint8Array(size));
  });

  return yield* newId(RequestIdSchema, random);
});

/**
 * Gives a component the request ID of the paid work the user asked for: `requestId` mints one on the first attempt
 * and returns the same one on every retry, so a retry after a lost answer reuses the work instead of paying again;
 * `settle` forgets it once the work was accepted or abandoned, so the next request is new work. The page never shows
 * the ID, so it lives in the component's own reference instead of a rendered atom.
 */
export const useRequestIntent = (): RequestIntent => {
  const pending = MutableRef.make(Option.none<RequestId>());

  const requestId = Effect.suspend(() => {
    return Option.match(MutableRef.get(pending), {
      onNone: () => {
        return Effect.tap(freshRequestId, (minted) => {
          return Effect.sync(() => {
            MutableRef.set(pending, Option.some(minted));
          });
        });
      },
      onSome: Effect.succeed,
    });
  });

  return {
    requestId,
    settle: Effect.sync(() => {
      MutableRef.set(pending, Option.none());
    }),
  };
};
