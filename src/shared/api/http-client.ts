import { Effect } from 'effect';
import { FetchHttpClient, HttpClient } from 'effect/http';

/**
 * Fetch options of every outbound request: redirects are answered rather than followed, so callers vet every hop.
 */
const NO_REDIRECTS: globalThis.RequestInit = { redirect: 'manual' };

/**
 * Effect's HTTP client as outbound adapters use it: redirects are returned instead of followed, no trace headers
 * leave for third parties, and each response lives in the caller's scope.
 */
export const outboundClient = (client: HttpClient.HttpClient) => {
  const configured = HttpClient.transformResponse(client, (response) => {
    return response.pipe(Effect.provideService(FetchHttpClient.RequestInit, NO_REDIRECTS), Effect.provideService(HttpClient.TracerPropagationEnabled, false));
  });

  return HttpClient.withScope(configured);
};
