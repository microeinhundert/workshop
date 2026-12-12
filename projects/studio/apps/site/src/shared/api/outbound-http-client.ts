import { Effect, Function } from 'effect';
import { FetchHttpClient, Headers, HttpClient } from 'effect/http';

/**
 * Fetch options of every outbound request: redirects are answered rather than followed, so callers vet every hop.
 */
const NO_REDIRECTS: globalThis.RequestInit = {
  redirect: 'manual',
};

/**
 * Header names whose values never appear in traces or logs: Effect's defaults plus `x-key`, the BFL API key header.
 */
const REDACTED_HEADER_NAMES = [...Headers.CurrentRedactedNames.defaultValue(), 'x-key'];

/**
 * Effect's HTTP client as a third party is reached with it: redirects are returned instead of followed, no trace
 * headers leave, no span records the request's URL, and credential headers are redacted. An adapter that scopes its
 * responses itself, such as the Snapshot Finder's providers, takes this client as it is.
 */
export const outboundTransport = (client: HttpClient.HttpClient) => {
  return HttpClient.transformResponse(client, (response) => {
    return response.pipe(
      Effect.provideService(FetchHttpClient.RequestInit, NO_REDIRECTS),
      Effect.provideService(HttpClient.TracerPropagationEnabled, false),
      Effect.provideService(HttpClient.TracerDisabledWhen, Function.constTrue),
      Effect.provideService(Headers.CurrentRedactedNames, REDACTED_HEADER_NAMES),
    );
  });
};

/**
 * Effect's HTTP client as outbound adapters use it: the {@link outboundTransport}, with each response in the caller's
 * scope.
 */
export const outboundClient = (client: HttpClient.HttpClient) => {
  return client.pipe(outboundTransport, HttpClient.withScope);
};
