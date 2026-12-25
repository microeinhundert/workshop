import { Context, Effect, Layer } from 'effect';
import { FetchHttpClient, HttpClient } from 'effect/http';

/**
 * The `fetch` implementation a stubbed HTTP client sends through.
 */
export type Fetcher = (typeof FetchHttpClient.Fetch)['Service'];

/**
 * An HTTP client that sends every request through the given `fetch` stub instead of the network: Effect's fetch-based
 * client, built in the calling test's scope, which reads the `fetch` to call from the running fiber.
 */
export const stubClient = Effect.fnUntraced(function* (fetch: Fetcher) {
  const services = yield* Layer.build(FetchHttpClient.layer);

  return HttpClient.transformResponse(Context.get(services, HttpClient.HttpClient), (response) => {
    return Effect.provideService(response, FetchHttpClient.Fetch, fetch);
  });
});
