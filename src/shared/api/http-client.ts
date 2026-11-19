import { Array, Effect, Number, String } from 'effect';
import { FetchHttpClient, Headers, HttpClient } from 'effect/http';

/**
 * Fetch options of every outbound request: redirects are answered rather than followed, so callers vet every hop.
 */
const NO_REDIRECTS: globalThis.RequestInit = { redirect: 'manual' };

/**
 * Header names whose values never appear in traces or logs: Effect's defaults plus `x-key`, the BFL API key header.
 */
const REDACTED_HEADER_NAMES = [...Headers.CurrentRedactedNames.defaultValue(), 'x-key'];

/**
 * Whether an HTTP status is a redirect, which outbound requests never follow.
 */
export const isRedirectStatus = Number.between({ maximum: 399, minimum: 300 });

/**
 * Whether an HTTP status reports success.
 */
export const isSuccessfulStatus = Number.between({ maximum: 299, minimum: 200 });

/**
 * Whether a URL embeds a username or password, which outbound URLs must never carry.
 */
export const hasCredentials = (url: URL) => {
  return String.isNonEmpty(url.username) || String.isNonEmpty(url.password);
};

/**
 * Whether a hostname ends with one of the given domain suffixes.
 */
export const hasHostSuffix = (hostname: string, suffixes: readonly string[]) => {
  return Array.some(suffixes, (suffix) => {
    return String.endsWith(suffix)(hostname);
  });
};

/**
 * Effect's HTTP client as outbound adapters use it: redirects are returned instead of followed, no trace headers
 * leave for third parties, credential headers are redacted, and each response lives in the caller's scope.
 */
export const outboundClient = (client: HttpClient.HttpClient) => {
  const configured = HttpClient.transformResponse(client, (response) => {
    return response.pipe(
      Effect.provideService(FetchHttpClient.RequestInit, NO_REDIRECTS),
      Effect.provideService(HttpClient.TracerPropagationEnabled, false),
      Effect.provideService(Headers.CurrentRedactedNames, REDACTED_HEADER_NAMES),
    );
  });

  return HttpClient.withScope(configured);
};
