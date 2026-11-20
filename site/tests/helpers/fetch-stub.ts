import { type MockInstance, vi } from '@effect/vitest';
import { Array, Effect, Option, Predicate, String } from 'effect';

import type { Fetcher } from '#tests/helpers/http-client-stub.ts';

/**
 * One outbound network call captured by the fetch stub.
 */
interface CapturedRequest {
  readonly init: RequestInit | undefined;
  readonly url: string;
}

/**
 * Outbound calls whose URL contains a fragment.
 */
export type RequestsMatching = (fragment: string) => readonly CapturedRequest[];

/**
 * Builds the response for one outbound request from its URL.
 */
type Responder = (url: string) => Response;

/**
 * Text of a captured request body; the provider client sends JSON as UTF-8 bytes.
 */
export const bodyText = (body: BodyInit | null | undefined) => {
  if (Predicate.isUint8Array(body)) {
    return new TextDecoder().decode(body);
  }

  return body;
};

/**
 * Fetch stub that answers every call with a fresh response built from the request URL.
 */
export const respondWith = (respond: Responder) => {
  return vi.fn<Fetcher>((input) => {
    return Effect.runPromise(
      Effect.sync(() => {
        return respond(new Request(input).url);
      }),
    );
  });
};

/**
 * Lists the outbound calls a fetch spy captured whose URL contains a fragment.
 */
export const createRequests = (fetch: MockInstance<typeof globalThis.fetch>): RequestsMatching => {
  return (fragment) => {
    const captured = Array.map(fetch.mock.calls, ([input, init]): CapturedRequest => {
      return { init, url: new Request(input).url };
    });

    return Array.filter(captured, (call) => {
      return String.includes(fragment)(call.url);
    });
  };
};

/**
 * The first outbound call a fetch spy captured; a test whose code under test sent nothing fails loudly.
 */
export const firstRequest = (fetch: MockInstance<typeof globalThis.fetch>) => {
  return Option.getOrThrow(Array.head(createRequests(fetch)('')));
};
