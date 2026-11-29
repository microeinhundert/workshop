import { Array, Effect, Option, pipe, Predicate, String } from 'effect';

import type { Fetcher } from '#src/features/http/lib/http-client-stub.ts';
import { recordedCalls, type ScriptedOperation, scriptedOperation } from '#src/shared/lib/scripted-operation.ts';

/**
 * The `fetch` a test scripts: it records every outbound call and answers each one from its script.
 */
export type FetchStub = ScriptedOperation<Parameters<Fetcher>, Promise<Response>>;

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
 * A scripted `fetch` that answers every call the given way until a test scripts it otherwise.
 */
export const scriptedFetch = (answer: Fetcher): FetchStub => {
  return scriptedOperation(answer);
};

/**
 * A scripted `fetch` that records every call and never answers one, for a test of a deadline or an interruption.
 */
export const neverAnswering = (): FetchStub => {
  return scriptedFetch(() => {
    return Promise.withResolvers<Response>().promise;
  });
};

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
  return scriptedFetch((input) => {
    return Effect.runPromise(
      Effect.sync(() => {
        return respond(new Request(input).url);
      }),
    );
  });
};

/**
 * Lists the outbound calls a fetch stub captured whose URL contains a fragment.
 */
export const createRequests = (fetch: FetchStub): RequestsMatching => {
  return (fragment) => {
    const captured = Array.map(recordedCalls(fetch), ([input, init]): CapturedRequest => {
      return {
        init,
        url: new Request(input).url,
      };
    });

    return Array.filter(captured, (call) => {
      return pipe(call.url, String.includes(fragment));
    });
  };
};

/**
 * The first outbound call a fetch stub captured; a test whose code under test sent nothing fails loudly.
 */
export const firstRequest = (fetch: FetchStub) => {
  return Option.getOrThrow(Array.head(createRequests(fetch)('')));
};
