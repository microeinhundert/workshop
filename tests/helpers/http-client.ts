import { Effect } from 'effect';
import { FetchHttpClient, HttpClient } from 'effect/http';

/**
 * The `fetch` implementation a stubbed HTTP client sends through.
 */
export type Fetcher = typeof globalThis.fetch;

/**
 * Effect's fetch-based HTTP client, which reads the `fetch` to call from the running fiber.
 */
const FETCH_CLIENT = Effect.runSync(
  Effect.gen(function* () {
    return yield* HttpClient.HttpClient;
  }).pipe(Effect.provide(FetchHttpClient.layer)),
);

/**
 * An HTTP client that sends every request through the given `fetch` stub instead of the network.
 */
export const stubClient = (fetch: Fetcher) => {
  return HttpClient.transformResponse(FETCH_CLIENT, (response) => {
    return Effect.provideService(response, FetchHttpClient.Fetch, fetch);
  });
};
