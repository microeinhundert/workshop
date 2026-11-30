import { Array, Duration, Effect, Schema } from 'effect';
import { type HttpClientRequest, HttpClientResponse } from 'effect/http';

import { type FlickrFailure, FlickrFailureSchema } from '#src/features/flickr/model/flickr-responses.ts';
import { providerFailure, providerRateLimited, providerRefused, type ProviderVoice, type ScopedHttpClient, sendToProvider } from '#src/shared/lib/provider-answers.ts';
import { ProviderNotConfigured, ProviderResponseInvalid, ProviderUnavailable, type SnapshotProviderError, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';

/**
 * Who the Flickr failures are reported for.
 */
export const FLICKR: ProviderVoice = {
  label: 'Flickr',
  provider: 'flickr',
};

/**
 * The longest one Flickr search or detail may take, from the first request to decoding the last answer.
 */
export const FLICKR_TIMEOUT = Duration.seconds(10);

/**
 * The error codes of Flickr's REST API that say the key itself is refused: 100 (invalid API key, or one that was
 * suspended or lacks the permission), 98 and 99 (login failed, not logged in) and 95 to 97 (SSL required, invalid or
 * missing signature).
 */
const KEY_REFUSED_CODES: readonly number[] = [95, 96, 97, 98, 99, 100];

/**
 * Whether an answer's JSON is Flickr's failure object.
 */
const isFailure = Schema.is(FlickrFailureSchema);

/**
 * The failure of a Flickr answer of one kind, with its message and, when there is one, the cause it keeps for the server.
 */
export const flickrFailure = (reason: SnapshotProviderFailureReason, message: string, cause?: unknown) => {
  return providerFailure(FLICKR, {
    cause,
    message,
    reason,
  });
};

/**
 * What Flickr's failure code says: the key is refused (`not-configured`, whose message names the setting), or the
 * service could not answer (`unavailable`). Flickr's own message stays out of the failure, since it may quote the key.
 */
export const failedAnswer = (failure: FlickrFailure): Effect.Effect<never, SnapshotProviderError> => {
  if (Array.contains(KEY_REFUSED_CODES, failure.code)) {
    return Effect.fail(
      flickrFailure(ProviderNotConfigured.make(), 'Flickr refused the API key; check FLICKR_API_KEY and its permitted use', {
        code: failure.code,
      }),
    );
  }

  return Effect.fail(
    flickrFailure(ProviderUnavailable.make(), `Flickr reported the error ${failure.code}`, {
      code: failure.code,
    }),
  );
};

/**
 * How a successful response is read: its body decoded to Flickr's failure object (status 200 with `stat: fail`) or the
 * answer, the failure handled by `onFailure` and the answer turned into a result by `valueOf`. A body that does not
 * decode is `invalid-response`.
 */
export const readerHandling = <Answer extends object, DecodeFailure, Value, Failure, HandledFailure>(
  decode: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Answer | FlickrFailure, DecodeFailure>,
  valueOf: (answer: Answer) => Effect.Effect<Value, Failure>,
  onFailure: (failure: FlickrFailure) => Effect.Effect<Value, HandledFailure>,
) => {
  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const answer = yield* decode(response).pipe(
      Effect.mapError((cause) => {
        return flickrFailure(ProviderResponseInvalid.make(), 'Flickr answered with a response the finder cannot read', cause);
      }),
    );

    if (isFailure(answer)) {
      return yield* onFailure(answer);
    }

    return yield* valueOf(answer);
  });
};

/**
 * How a successful response is read when every failure of Flickr's is a failure of the provider
 * ({@link readerHandling}, with {@link failedAnswer}).
 */
export const readerOf = <Answer extends object, DecodeFailure, Value, Failure>(decode: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Answer | FlickrFailure, DecodeFailure>, valueOf: (answer: Answer) => Effect.Effect<Value, Failure>) => {
  return readerHandling(decode, valueOf, failedAnswer);
};

/**
 * Sends a request and reads the answer to it with `read`: a refusal to go faster (429) is `rate-limited`, any other
 * status than success `unavailable`, and a request that cannot be sent `unavailable` too.
 */
export const answerTo = <Value, Failure>(client: ScopedHttpClient, request: HttpClientRequest.HttpClientRequest, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure>) => {
  return sendToProvider(FLICKR, client, {
    readAnswer: HttpClientResponse.matchStatus({
      '2xx': read,
      429: (response) => {
        return providerRateLimited(FLICKR, response);
      },
      orElse: (response) => {
        return providerRefused(FLICKR, response);
      },
    }),
    request,
  });
};
