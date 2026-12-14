import { Array, Effect, Schema } from 'effect';
import type { HttpClientResponse } from 'effect/http';

import { type FlickrFailure, FlickrFailureSchema } from '#src/features/flickr/model/flickr-responses.ts';
import { decodedBody, providerFailure } from '#src/shared/lib/provider-answers.ts';
import { FLICKR } from '#src/shared/model/provider-voice.ts';
import { ProviderNotConfigured, ProviderUnavailable, type SnapshotProviderError, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';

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
 * The failure of a Flickr answer of one kind, with its message and, when there is one, the cause it keeps for the
 * server.
 */
export const flickrFailure = (reason: SnapshotProviderFailureReason, message: string, cause?: unknown) => {
  return providerFailure(FLICKR, {
    cause,
    message,
    reason,
  });
};

/**
 * What Flickr's failure code says: the key is refused (`not-configured`, whose message names the effect and whose cause
 * names the setting to check), or the service could not answer (`unavailable`). Flickr's own message stays out of the
 * failure, since it may quote the key.
 */
export const failedAnswer = (failure: FlickrFailure): Effect.Effect<never, SnapshotProviderError> => {
  if (Array.contains(KEY_REFUSED_CODES, failure.code)) {
    return Effect.fail(
      flickrFailure(ProviderNotConfigured.make(), 'Flickr refused this Studio’s access, so its photographs are not searched.', {
        check: 'FLICKR_API_KEY and its permitted use',
        code: failure.code,
      }),
    );
  }

  return Effect.fail(
    flickrFailure(ProviderUnavailable.make(), 'Flickr could not answer just now, so its photographs are not searched.', {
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
  const body = decodedBody(FLICKR, decode);

  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const answer = yield* body(response);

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
