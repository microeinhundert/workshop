import { Config, Duration, Effect, Layer, Predicate, Schema } from 'effect';
import { HttpClient, type HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { commonsSearchRequest } from '#src/features/commons/api/commons-requests.ts';
import { CommonsSearchResponseSchema } from '#src/features/commons/model/commons-responses.ts';
import { commonsPage } from '#src/features/commons/model/commons-snapshots.ts';
import { SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import { type ProviderSearch, SnapshotProvider } from '#src/shared/model/snapshot-provider.ts';

/**
 * The setting that holds the identifying user agent the Commons requests carry.
 */
const USER_AGENT_SETTING = 'WIKIMEDIA_USER_AGENT';

/**
 * The longest one Commons search may take.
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
 * A Commons failure of one kind, with its message.
 */
const commonsFailure = (reason: SnapshotProviderError['reason'], message: string) => {
  return SnapshotProviderError.make({
    message,
    provider: 'commons',
    reason,
  });
};

/**
 * The search's answer, once Commons answered with success: a refusal to go faster is `rate-limited`, any other status
 * `unavailable`, and a body that is not a search answer, or one that reports an error, `invalid-response`.
 */
const readAnswer = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  if (response.status === 429) {
    return yield* commonsFailure('rate-limited', 'Wikimedia Commons asked to slow down; try again shortly');
  }

  if (response.status < 200 || response.status >= 300) {
    return yield* commonsFailure('unavailable', `Wikimedia Commons answered with status ${response.status}`);
  }

  const answer = yield* searchBody(response).pipe(
    Effect.mapError(() => {
      return commonsFailure('invalid-response', 'Wikimedia Commons answered with a response the finder cannot read');
    }),
  );

  if (Predicate.isNotUndefined(answer.error)) {
    return yield* commonsFailure('invalid-response', `Wikimedia Commons reported the error ${answer.error.code}`);
  }

  return commonsPage(answer);
});

/**
 * Searches Commons for one page of files.
 */
const searchWith = (client: HttpClient.HttpClient) => {
  return Effect.fn('CommonsProvider.search')(function* (search: ProviderSearch) {
    const userAgent = yield* USER_AGENT.pipe(
      Effect.mapError(() => {
        return commonsFailure('configuration', `Set ${USER_AGENT_SETTING} to the user agent that identifies this Studio to Wikimedia`);
      }),
    );

    const response = yield* client.execute(commonsSearchRequest(search, userAgent)).pipe(
      Effect.timeout(SEARCH_TIMEOUT),
      Effect.mapError(() => {
        return commonsFailure('unavailable', 'Wikimedia Commons could not be reached');
      }),
    );

    return yield* readAnswer(response);
  });
};

/**
 * Builds the Wikimedia Commons provider: a file search in the file namespace, answered in one batch with each file's
 * information, on the HTTP client it is given. Each search reads the identifying user agent from
 * `WIKIMEDIA_USER_AGENT`, and fails with a `configuration` error that names the setting while it is missing.
 */
const make = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;

  return SnapshotProvider.of({
    name: 'commons',
    search: searchWith(client),
  });
});

/**
 * The Wikimedia Commons provider ({@link make}), and the layer that provides it as the {@link SnapshotProvider}.
 */
export const CommonsProvider = {
  layer: Layer.effect(SnapshotProvider, make),
  make,
};
