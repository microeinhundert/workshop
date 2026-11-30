import { Effect, Predicate } from 'effect';
import { type HttpClientRequest, HttpClientResponse } from 'effect/http';

import { providerFailure, providerRateLimited, providerRefused, type ProviderVoice, type ScopedHttpClient, sendToProvider } from '#src/shared/lib/provider-answers.ts';
import { ProviderResponseInvalid, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';

/**
 * Who the Commons failures are reported for.
 */
export const COMMONS: ProviderVoice = {
  label: 'Wikimedia Commons',
  provider: 'commons',
};

/**
 * The HTTP client the Commons requests go out on: its responses are released with the scope of the request.
 */
export type CommonsClient = ScopedHttpClient;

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
  return providerFailure(COMMONS, {
    cause,
    message,
    reason,
  });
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
export const answerTo = <Value, Failure>(client: CommonsClient, request: HttpClientRequest.HttpClientRequest, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure>) => {
  return sendToProvider(COMMONS, client, {
    readAnswer: HttpClientResponse.matchStatus({
      '2xx': read,
      429: (response) => {
        return providerRateLimited(COMMONS, response);
      },
      orElse: (response) => {
        return providerRefused(COMMONS, response);
      },
    }),
    request,
  });
};
