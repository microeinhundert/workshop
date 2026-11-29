import { Config, Duration, Effect, Function, Layer, Option, Predicate, Schema, type Scope } from 'effect';
import { Headers, HttpClient, type HttpClientError, type HttpClientRequest, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { commonsSearchRequest } from '#src/features/commons/api/commons-requests.ts';
import { CommonsSearchResponseSchema } from '#src/features/commons/model/commons-responses.ts';
import { commonsPage } from '#src/features/commons/model/commons-snapshots.ts';
import { ProviderNotConfigured, ProviderRateLimited, ProviderResponseInvalid, ProviderUnavailable, SnapshotProviderError, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';
import { type ProviderSearch, SnapshotProvider } from '#src/shared/model/snapshot-provider.ts';

/**
 * The setting that holds the identifying user agent the Commons requests carry.
 */
const USER_AGENT_SETTING = 'WIKIMEDIA_USER_AGENT';

/**
 * The longest one Commons search may take, from sending the request to decoding the answer.
 */
const SEARCH_TIMEOUT = Duration.seconds(10);

/**
 * The identifying user agent from the settings.
 */
const USER_AGENT = Config.schema(Schema.NonEmptyString, USER_AGENT_SETTING);

/**
 * The body of a search's answer, decoded.
 */
const searchBody = HttpIncomingMessage.schemaBodyJson(CommonsSearchResponseSchema);

/**
 * The seconds Commons asked to wait, when its `Retry-After` header holds a whole number of them.
 */
const RETRY_AFTER_SECONDS = Schema.decodeOption(Schema.NumberFromString.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)));

/**
 * A Commons failure of one kind, with its message and, when there is one, the cause it keeps for the server.
 */
const commonsFailure = (reason: SnapshotProviderFailureReason, message: string, cause?: unknown) => {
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

  return Effect.fail(
    commonsFailure(
      ProviderRateLimited.make(
        Option.match(retryAfter, {
          onNone: Function.constant({}),
          onSome: (seconds) => {
            return {
              retryAfter: seconds,
            };
          },
        }),
      ),
      'Wikimedia Commons asked to slow down; try again shortly',
    ),
  );
};

/**
 * The failure for any other status than success.
 */
const refused = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(commonsFailure(ProviderUnavailable.make(), `Wikimedia Commons answered with status ${response.status}`));
};

/**
 * The page of a successful answer: a body that is not a search answer, or one that reports an error, is
 * `invalid-response`.
 */
const readPage = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const answer = yield* searchBody(response).pipe(
    Effect.mapError((cause) => {
      return commonsFailure(ProviderResponseInvalid.make(), 'Wikimedia Commons answered with a response the finder cannot read', cause);
    }),
  );

  if (Predicate.isNotUndefined(answer.error)) {
    return yield* commonsFailure(ProviderResponseInvalid.make(), `Wikimedia Commons reported the error ${answer.error.code}`);
  }

  return commonsPage(answer);
});

/**
 * The search's answer: a refusal to go faster (429) is `rate-limited`, any other status than success `unavailable`.
 */
const readAnswer = HttpClientResponse.matchStatus({
  '2xx': readPage,
  429: rateLimited,
  orElse: refused,
});

/**
 * Runs a search under its deadline, covering the request, the reading of the body and its decoding, and fails
 * `unavailable` when Commons takes longer. The scope releases the response, read or not, once the search ends.
 */
const withDeadline = Effect.fn('CommonsProvider.withDeadline')(function* <Success, Failure, Requirements>(search: Effect.Effect<Success, Failure, Requirements>) {
  return yield* Effect.scoped(search).pipe(
    Effect.timeoutOrElse({
      duration: SEARCH_TIMEOUT,
      orElse: () => {
        return Effect.fail(commonsFailure(ProviderUnavailable.make(), 'Wikimedia Commons did not answer in time'));
      },
    }),
  );
});

/**
 * Sends a request and reads the answer to it, failing `unavailable` when it cannot be sent.
 */
const answerTo = Effect.fnUntraced(function* (client: HttpClient.HttpClient.With<HttpClientError.HttpClientError, Scope.Scope>, request: HttpClientRequest.HttpClientRequest) {
  const response = yield* client.execute(request).pipe(
    Effect.mapError((cause) => {
      return commonsFailure(ProviderUnavailable.make(), 'Wikimedia Commons could not be reached', cause);
    }),
  );

  return yield* readAnswer(response);
});

/**
 * Searches Commons for one page of files.
 */
const searchWith = (client: HttpClient.HttpClient.With<HttpClientError.HttpClientError, Scope.Scope>) => {
  return Effect.fn('CommonsProvider.search')(function* (search: ProviderSearch) {
    const userAgent = yield* USER_AGENT.pipe(
      Effect.mapError((cause) => {
        return commonsFailure(ProviderNotConfigured.make(), `Set ${USER_AGENT_SETTING} to the user agent that identifies this Studio to Wikimedia`, cause);
      }),
    );

    return yield* withDeadline(answerTo(client, commonsSearchRequest(search, userAgent)));
  });
};

/**
 * Builds the Wikimedia Commons provider: a file search in the file namespace, answered in one batch with each file's
 * information, on the HTTP client it is given. Each search reads the identifying user agent from
 * `WIKIMEDIA_USER_AGENT`, and fails with a `ProviderNotConfigured` reason that names the setting while it is missing.
 * The deadline covers the whole search, and each search's responses are released when it ends.
 */
const make = HttpClient.HttpClient.useSync((client) => {
  return SnapshotProvider.of({
    name: 'commons',
    search: searchWith(HttpClient.withScope(client)),
  });
});

/**
 * The Wikimedia Commons provider ({@link make}), and the layer that provides it as the {@link SnapshotProvider}, which
 * still needs an `HttpClient` (hence `layerNoDeps`).
 */
export const CommonsProvider = {
  layerNoDeps: Layer.effect(SnapshotProvider, make),
  make,
};
