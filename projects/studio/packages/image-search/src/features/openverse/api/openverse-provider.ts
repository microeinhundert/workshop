import { Effect, Option } from 'effect';
import { HttpClient, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { OPENVERSE, OPENVERSE_TIMEOUT } from '#src/features/openverse/api/openverse-answers.ts';
import { detailWith } from '#src/features/openverse/api/openverse-detail.ts';
import { openverseSearchRequest } from '#src/features/openverse/api/openverse-requests.ts';
import { cachedToken, type TokenAnswer } from '#src/features/openverse/api/openverse-token.ts';
import { OpenverseSearchResponseSchema } from '#src/features/openverse/model/openverse-responses.ts';
import { openversePage } from '#src/features/openverse/model/openverse-snapshots.ts';
import { providerFailure, providerRateLimited, providerRefused, providerTimedOut, type ScopedHttpClient, sendToProvider } from '#src/shared/lib/provider-answers.ts';
import { ProviderResponseInvalid, type SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { ProviderSearch, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';

/**
 * The body of a search's answer, decoded.
 */
const searchBody = HttpIncomingMessage.schemaBodyJson(OpenverseSearchResponseSchema);

/**
 * The page of a successful answer: a body that is not a search answer is `invalid-response`.
 */
const readPage = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const answer = yield* searchBody(response).pipe(
    Effect.mapError((cause) => {
      return providerFailure(OPENVERSE, {
        cause,
        message: 'Openverse answered with a response the finder cannot read',
        reason: ProviderResponseInvalid.make(),
      });
    }),
  );

  return openversePage(answer);
});

/**
 * The search's answer: a refusal to go faster (429) is `rate-limited`, any other status than success `unavailable`.
 */
const readAnswer = HttpClientResponse.matchStatus({
  '2xx': readPage,
  429: (response) => {
    return providerRateLimited(OPENVERSE, response);
  },
  orElse: (response) => {
    return providerRefused(OPENVERSE, response);
  },
});

/**
 * Searches Openverse for one page of images, as the registered client when its credentials are set, under a deadline
 * that covers the token, the request, the reading of the body and its decoding; the scope releases the response, read
 * or not, once the search ends.
 */
const searchWith = (client: ScopedHttpClient, token: Effect.Effect<TokenAnswer, SnapshotProviderError>) => {
  return Effect.fn('OpenverseProvider.search')(
    function* (search: ProviderSearch) {
      const answer = yield* token;

      const bearer = Option.map(answer, (granted) => {
        return granted.access_token;
      });

      return yield* sendToProvider(OPENVERSE, client, {
        readAnswer,
        request: openverseSearchRequest(search, bearer),
      });
    },
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: OPENVERSE_TIMEOUT,
      orElse: () => {
        return providerTimedOut(OPENVERSE);
      },
    }),
  );
};

/**
 * Builds the Openverse provider: an image search of the Openverse API (v1) for photographs under the licences the
 * finder can pass, on the HTTP client it is given. It searches anonymously, and as a registered client (OAuth2
 * `client_credentials`, the token kept until it nearly expires) when `OPENVERSE_CLIENT_ID` and
 * `OPENVERSE_CLIENT_SECRET` are both set. The deadline covers the whole search, and each search's responses are
 * released when it ends.
 */
const make = HttpClient.HttpClient.use((httpClient) => {
  const client = HttpClient.withScope(httpClient);

  return cachedToken(client).pipe(
    Effect.map((token): SnapshotProviderPort => {
      return {
        detail: detailWith(client, token),
        name: 'openverse',
        search: searchWith(client, token),
      };
    }),
  );
});

/**
 * The Openverse provider ({@link make}), which still needs an `HttpClient`.
 */
export const OpenverseProvider = {
  make,
};
