import { Effect } from 'effect';
import { FetchHttpClient, HttpClient, type HttpClientRequest } from 'effect/http';

export type Fetcher = typeof globalThis.fetch;

/** First-party Fetch client, with manual redirects and request-scoped response ownership. */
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
