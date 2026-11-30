import { Config, Duration, Effect, Function, Option, Predicate, Schema } from 'effect';
import { HttpClient, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { commonsSearchRequest } from '#src/features/commons/api/commons-requests.ts';
import { CommonsSearchResponseSchema } from '#src/features/commons/model/commons-responses.ts';
import { commonsPage } from '#src/features/commons/model/commons-snapshots.ts';
import { providerFailure, providerRateLimited, providerRefused, providerTimedOut, type ProviderVoice, type ScopedHttpClient, sendToProvider } from '#src/shared/lib/provider-answers.ts';
import { ProviderNotConfigured, ProviderResponseInvalid } from '#src/shared/model/snapshot-failures.ts';
import type { ProviderPage, ProviderSearch, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';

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
 * Who Commons failures are reported for.
 */
const COMMONS: ProviderVoice = {
  label: 'Wikimedia Commons',
  provider: 'commons',
};

/**
 * The page of a successful answer: a body that is not a search answer, or one that reports an error, is
 * `invalid-response`.
 */
const readPage = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const answer = yield* searchBody(response).pipe(
    Effect.mapError((cause) => {
      return providerFailure(COMMONS, {
        cause,
        message: 'Wikimedia Commons answered with a response the finder cannot read',
        reason: ProviderResponseInvalid.make(),
      });
    }),
  );

  if (Predicate.isNotUndefined(answer.error)) {
    return yield* providerFailure(COMMONS, {
      message: `Wikimedia Commons reported the error ${answer.error.code}`,
      reason: ProviderResponseInvalid.make(),
    });
  }

  return commonsPage(answer);
});

/**
 * The search's answer: a refusal to go faster (429) is `rate-limited`, any other status than success `unavailable`.
 */
const readAnswer = HttpClientResponse.matchStatus({
  '2xx': readPage,
  429: (response) => {
    return providerRateLimited(COMMONS, response);
  },
  orElse: (response) => {
    return providerRefused(COMMONS, response);
  },
});

/**
/**
 * The page of a search: a geosearch of an area has no continuation, so its results end with its page.
 */
const endedInArea = (search: ProviderSearch, page: ProviderPage): ProviderPage => {
  return Option.match(search.area, {
    onNone: Function.constant(page),
    onSome: () => {
      return {
        ...page,
        continuation: Option.none(),
      };
    },
  });
};

/**
 * Searches Commons for one page of files, under a deadline that covers the request, the reading of the body and its
 * decoding; the scope releases the response, read or not, once the search ends.
 */
const searchWith = (client: ScopedHttpClient) => {
  return Effect.fn('CommonsProvider.search')(
    function* (search: ProviderSearch) {
      const userAgent = yield* USER_AGENT.pipe(
        Effect.mapError((cause) => {
          return providerFailure(COMMONS, {
            cause,
            message: `Set ${USER_AGENT_SETTING} to the user agent that identifies this Studio to Wikimedia`,
            reason: ProviderNotConfigured.make(),
          });
        }),
      );

      const page = yield* sendToProvider(COMMONS, client, {
        readAnswer,
        request: commonsSearchRequest(search, userAgent),
      });

      return endedInArea(search, page);
    },
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: SEARCH_TIMEOUT,
      orElse: () => {
        return providerTimedOut(COMMONS);
      },
    }),
  );
};

/**
 * Builds the Wikimedia Commons provider: a file search in the file namespace, answered in one batch with each file's
 * information, on the HTTP client it is given. Each search reads the identifying user agent from
 * `WIKIMEDIA_USER_AGENT`, and fails with a `ProviderNotConfigured` reason that names the setting while it is missing.
 * The deadline covers the whole search, and each search's responses are released when it ends.
 */
const make = HttpClient.HttpClient.useSync((httpClient): SnapshotProviderPort => {
  return {
    name: 'commons',
    search: searchWith(HttpClient.withScope(httpClient)),
  };
});

/**
 * The Wikimedia Commons provider ({@link make}), which still needs an `HttpClient`.
 */
export const CommonsProvider = {
  make,
};
