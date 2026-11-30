import { Effect, Option, Predicate, Schema, type Scope } from 'effect';
import { Headers, type HttpClient, type HttpClientError, type HttpClientRequest, HttpClientResponse } from 'effect/http';

import { optionalField } from '#src/features/commons/model/optional-field.ts';
import { ProviderRateLimited, ProviderResponseInvalid, ProviderUnavailable, SnapshotProviderError, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';

/**
 * The seconds Commons asked to wait, when its `Retry-After` header holds a whole number of them.
 */
const RETRY_AFTER_SECONDS = Schema.decodeOption(Schema.NumberFromString.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)));

/**
 * The HTTP client the Commons requests go out on: its responses are released with the scope of the request.
 */
export type CommonsClient = HttpClient.HttpClient.With<HttpClientError.HttpClientError, Scope.Scope>;

/**
 * What every answer of the Commons API may hold besides its result: the error it reports instead.
 */
export interface CommonsAnswer {
  readonly error?: {
    readonly code: string;
  };
}

/**
 * A Commons failure of one kind, with its message and, when there is one, the cause it keeps for the server.
 */
export const commonsFailure = (reason: SnapshotProviderFailureReason, message: string, cause?: unknown) => {
  return SnapshotProviderError.make({
    cause,
    message,
    provider: 'commons',
    reason,
  });
};

/**
 * The failure for a refusal to go faster, with the wait Commons asked for when it named one.
 */
const rateLimited = (response: HttpClientResponse.HttpClientResponse) => {
  const retryAfter = Option.flatMap(Headers.get(response.headers, 'retry-after'), RETRY_AFTER_SECONDS);

  return Effect.fail(commonsFailure(ProviderRateLimited.make(optionalField('retryAfter', retryAfter)), 'Wikimedia Commons asked to slow down; try again shortly'));
};

/**
 * The failure for any other status than success.
 */
const refused = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(commonsFailure(ProviderUnavailable.make(), `Wikimedia Commons answered with status ${response.status}`));
};

/**
 * How a successful response is read: its body decoded by `decode`, then turned into a result by `valueOf`. A body that
 * does not decode, or one that reports an error, is `invalid-response`.
 */
export const readerOf = <Answer extends CommonsAnswer, DecodeFailure, Value, Failure>(decode: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Answer, DecodeFailure>, valueOf: (answer: Answer) => Effect.Effect<Value, Failure>) => {
  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const answer = yield* decode(response).pipe(
      Effect.mapError((cause) => {
        return commonsFailure(ProviderResponseInvalid.make(), 'Wikimedia Commons answered with a response the finder cannot read', cause);
      }),
    );

    if (Predicate.isNotUndefined(answer.error)) {
      return yield* commonsFailure(ProviderResponseInvalid.make(), `Wikimedia Commons reported the error ${answer.error.code}`);
    }

    return yield* valueOf(answer);
  });
};

/**
 * Sends a request and reads the answer to it with `read`: a refusal to go faster (429) is `rate-limited`, any other
 * status than success `unavailable`, and a request that cannot be sent `unavailable` too.
 */
export const answerTo = Effect.fnUntraced(function* <Value, Failure>(client: CommonsClient, request: HttpClientRequest.HttpClientRequest, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure>) {
  const response = yield* client.execute(request).pipe(
    Effect.mapError((cause) => {
      return commonsFailure(ProviderUnavailable.make(), 'Wikimedia Commons could not be reached', cause);
    }),
  );

  return yield* HttpClientResponse.matchStatus({
    '2xx': read,
    429: rateLimited,
    orElse: refused,
  })(response);
});
