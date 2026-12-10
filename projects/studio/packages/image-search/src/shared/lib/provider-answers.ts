import { Effect, Option, Schema, type Scope } from 'effect';
import { Headers, type HttpClient, HttpClientError, type HttpClientRequest, type HttpClientResponse } from 'effect/http';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import { ProviderRateLimited, ProviderUnavailable, SnapshotProviderError, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';

/**
 * The seconds a provider asked to wait, when its `Retry-After` header holds a whole number of them.
 */
const RETRY_AFTER_SECONDS = Schema.decodeOption(Schema.NumberFromString.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)));

/**
 * A provider's HTTP client with the responses in the caller's scope.
 */
export type ScopedHttpClient = HttpClient.HttpClient.With<HttpClientError.HttpClientError, Scope.Scope>;

/**
 * Who a failure is reported for: the provider, and the name its messages use. Every provider adapter reports a refusal
 * to go faster (429, with the wait the provider asked for), any other status than success, a request that cannot be
 * sent and a search that outlived its deadline the same way.
 */
export interface ProviderVoice {
  readonly label: string;
  readonly provider: SnapshotProviderName;
}

/**
 * What a failure of a provider says: why, in which words and, when there is one, the cause it keeps for the server.
 */
export interface ProviderFailureDetail {
  readonly cause?: unknown;
  readonly message: string;
  readonly reason: SnapshotProviderFailureReason;
}

/**
 * A request to a provider and how its answer is read.
 */
export interface ProviderExchange<Answer, ReadFailure, Needs> {
  readonly readAnswer: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Answer, ReadFailure, Needs>;
  readonly request: HttpClientRequest.HttpClientRequest;
}

/**
 * What a request that could not be sent keeps as its cause: the kind of the HTTP client's failure (`kind`, its reason's
 * tag, such as `TransportError`) and its message, never
 * the failure itself, which holds the request with its body (the token request's client secret) and headers (a bearer
 * token).
 */
const unsentCause = (cause: HttpClientError.HttpClientError) => {
  return {
    kind: cause.reason._tag,
    message: cause.message,
  };
};

/**
 * What a provider's failure keeps as its cause: an HTTP client's failure reduced as for a request that could not be
 * sent, whether the request failed or its answer could not be read (either way it holds the request, with a key or
 * client secret in its body or a bearer token in its headers); any other cause, such as a schema failure, as it is.
 */
const keptCause = (cause: unknown) => {
  if (HttpClientError.isHttpClientError(cause)) {
    return unsentCause(cause);
  }

  return cause;
};

/**
 * A failure of a provider, with the cause it keeps for the server when there is one.
 */
export const providerFailure = (voice: ProviderVoice, detail: ProviderFailureDetail) => {
  return SnapshotProviderError.make({
    cause: keptCause(detail.cause),
    message: detail.message,
    provider: voice.provider,
    reason: detail.reason,
  });
};

/**
 * The failure for a refusal to go faster, with the wait the provider asked for when it named one.
 */
export const providerRateLimited = (voice: ProviderVoice, response: HttpClientResponse.HttpClientResponse) => {
  const retryAfter = Option.flatMap(Headers.get(response.headers, 'retry-after'), RETRY_AFTER_SECONDS);

  return Effect.fail(
    providerFailure(voice, {
      message: `${voice.label} asked to slow down; try again shortly`,
      reason: ProviderRateLimited.make(optionalField('retryAfter', retryAfter)),
    }),
  );
};

/**
 * The failure for any other status than success.
 */
export const providerRefused = (voice: ProviderVoice, response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(
    providerFailure(voice, {
      message: `${voice.label} answered with status ${response.status}`,
      reason: ProviderUnavailable.make(),
    }),
  );
};

/**
 * The failure of a search that outlived its deadline.
 */
export const providerTimedOut = (voice: ProviderVoice) => {
  return Effect.fail(
    providerFailure(voice, {
      message: `${voice.label} did not answer in time`,
      reason: ProviderUnavailable.make(),
    }),
  );
};

/**
 * Sends a request and reads the answer to it, failing `unavailable` when it cannot be sent.
 */
export const sendToProvider = Effect.fnUntraced(function* <Answer, ReadFailure, Needs>(voice: ProviderVoice, client: ScopedHttpClient, exchange: ProviderExchange<Answer, ReadFailure, Needs>) {
  const response = yield* client.execute(exchange.request).pipe(
    Effect.mapError((cause) => {
      return providerFailure(voice, {
        cause,
        message: `${voice.label} could not be reached`,
        reason: ProviderUnavailable.make(),
      });
    }),
  );

  return yield* exchange.readAnswer(response);
});
