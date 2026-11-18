import { Effect } from 'effect';
import { FetchHttpClient, HttpClient, type HttpClientRequest } from 'effect/http';

/**
 * The `fetch` implementation an outbound adapter calls; tests inject a stub.
 */
export type Fetcher = typeof globalThis.fetch;

/**
 * Executes a request through Effect's Fetch client on the given `fetch`.
 * Redirects are returned instead of followed, so callers can vet every hop, and the response lives in the caller's scope.
 */
export const execute = (request: HttpClientRequest.HttpClientRequest, fetcher: Fetcher) => {
  return Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;

    return yield* HttpClient.withScope(client).execute(request);
  }).pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
    Effect.provideService(FetchHttpClient.Fetch, fetcher),
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: 'manual' }),
  );
};
