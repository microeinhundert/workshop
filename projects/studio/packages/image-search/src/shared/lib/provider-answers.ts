import { Duration, Effect, Option, Schema, type Scope } from 'effect';
import { Headers, type HttpClient, HttpClientError, type HttpClientRequest, HttpClientResponse } from 'effect/http';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import type { ProviderVoice } from '#src/shared/model/provider-voice.ts';
import { ProviderRateLimited, ProviderResponseInvalid, ProviderUnavailable, SnapshotProviderError, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';

/**
 * The seconds a provider asked to wait, when its `Retry-After` header holds a whole number of them.
 */
const RETRY_AFTER_SECONDS = Schema.decodeOption(Schema.NumberFromString.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)));

/**
 * A provider's HTTP client with the responses in the caller's scope.
 */
export type ScopedHttpClient = HttpClient.HttpClient.With<HttpClientError.HttpClientError, Scope.Scope>;

/**
 * The longest one search or detail of a provider may take, from its first request to decoding its last answer.
 */
const PROVIDER_TIMEOUT = Duration.seconds(10);

/**
 * How a response is read into an answer.
 */
type ResponseReader<Value, Failure, Needs = never> = (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure, Needs>;

/**
 * A decimal digit of a status.
 */
type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

/**
 * A status every exchange reads the same way, so that no exchange may name it: a success, which `read` reads, and the
 * refusal to go faster (429).
 */
type FixedStatus = '429' | `2${Digit}${Digit}`;

/**
 * How the responses of statuses are read, by the status.
 */
type ReadersByStatus<Value, Failure> = {
  readonly [Key in number]: ResponseReader<Value, Failure>;
};

/**
 * How the responses of further statuses are read, by the status. A reader under a fixed status is refused, also in
 * an object built elsewhere.
 */
export type StatusReaders<Value, Failure> = ReadersByStatus<Value, Failure> & {
  readonly [Key in FixedStatus]?: never;
};

/**
 * What a failure of a provider says: why, in which words and, when there is one, the cause it keeps for the server.
 */
interface ProviderFailureDetail {
  readonly cause?: unknown;
  readonly message: string;
  readonly reason: SnapshotProviderFailureReason;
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
const providerRateLimited = (voice: ProviderVoice, response: HttpClientResponse.HttpClientResponse) => {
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
const providerRefused = (voice: ProviderVoice, response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(
    providerFailure(voice, {
      message: `${voice.label} answered with status ${response.status}`,
      reason: ProviderUnavailable.make(),
    }),
  );
};

/**
 * A successful response's body, decoded by `decode`. The body is read first, which the response keeps for `decode`: a
 * body that breaks off is `unavailable`, since the next request may get all of it, and a body that does not decode is
 * `invalid-response`, in the words of `unreadable`.
 */
export const decodedBody = <Answer, DecodeFailure>(voice: ProviderVoice, decode: ResponseReader<Answer, DecodeFailure>, unreadable = `${voice.label} answered with a response the finder cannot read`) => {
  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    yield* response.text.pipe(
      Effect.mapError((cause) => {
        return providerFailure(voice, {
          cause,
          message: `${voice.label} stopped answering before its response was read`,
          reason: ProviderUnavailable.make(),
        });
      }),
    );

    return yield* decode(response).pipe(
      Effect.mapError((cause) => {
        return providerFailure(voice, {
          cause,
          message: unreadable,
          reason: ProviderResponseInvalid.make(),
        });
      }),
    );
  });
};

/**
 * A request to a provider and how its answer is read.
 */
interface ProviderExchange<Value, Failure, Needs, OtherValue, OtherFailure> {
  /**
   * How the responses of further statuses are read, such as a 404 that says a photograph is not held.
   */
  readonly otherStatuses?: StatusReaders<OtherValue, OtherFailure>;
  /**
   * How a successful response is read.
   */
  readonly read: ResponseReader<Value, Failure, Needs>;
  /**
   * The request to send.
   */
  readonly request: HttpClientRequest.HttpClientRequest;
}

/**
 * Sends a request and reads the answer to it. Every provider adapter reports the same way: a successful response is
 * read as the exchange says, a refusal to go faster (429) is `rate-limited` with the wait the provider asked for, any
 * other status the exchange does not name is `unavailable`, and so is a request that cannot be sent.
 */
export const answerTo = Effect.fnUntraced(function* <Value, Failure, Needs, OtherValue = never, OtherFailure = never>(voice: ProviderVoice, client: ScopedHttpClient, exchange: ProviderExchange<Value, Failure, Needs, OtherValue, OtherFailure>) {
  const response = yield* client.execute(exchange.request).pipe(
    Effect.mapError((cause) => {
      return providerFailure(voice, {
        cause,
        message: `${voice.label} could not be reached`,
        reason: ProviderUnavailable.make(),
      });
    }),
  );

  const otherStatuses: ReadersByStatus<OtherValue, OtherFailure> = exchange.otherStatuses ?? {};

  return yield* HttpClientResponse.matchStatus(response, {
    ...otherStatuses,
    '2xx': exchange.read,
    429: () => {
      return providerRateLimited(voice, response);
    },
    orElse: () => {
      return providerRefused(voice, response);
    },
  });
});

/**
 * Bounds a search, a detail or a request whose answer is kept for several of them (a token, a licence list) by the
 * deadline that covers its requests, the reading of their bodies and their decoding; the scope releases the responses,
 * read or not, once it ends. One that outlives the deadline fails `unavailable`. A search waiting for a kept answer
 * waits no longer than its own deadline, while the request for that answer runs under a deadline of its own.
 */
export const withinProviderDeadline = (voice: ProviderVoice) => {
  return <Value, Failure, Requirements>(request: Effect.Effect<Value, Failure, Requirements>) => {
    return request.pipe(
      Effect.scoped,
      Effect.timeoutOrElse({
        duration: PROVIDER_TIMEOUT,
        orElse: () => {
          return Effect.fail(
            providerFailure(voice, {
              message: `${voice.label} did not answer in time`,
              reason: ProviderUnavailable.make(),
            }),
          );
        },
      }),
    );
  };
};
