import { Config, Duration, Effect, Exit, Number, Option } from 'effect';
import { HttpClient, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { openverseSearchRequest, openverseTokenRequest } from '#src/features/openverse/api/openverse-requests.ts';
import { OpenverseSearchResponseSchema, type OpenverseTokenResponse, OpenverseTokenResponseSchema } from '#src/features/openverse/model/openverse-responses.ts';
import { openversePage } from '#src/features/openverse/model/openverse-snapshots.ts';
import { providerFailure, providerRateLimited, providerRefused, providerTimedOut, type ProviderVoice, type ScopedHttpClient, sendToProvider } from '#src/shared/lib/provider-answers.ts';
import { ProviderNotConfigured, ProviderResponseInvalid, type SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { ProviderSearch, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';

/**
 * The setting that holds the client id of a registered Openverse client.
 */
const CLIENT_ID_SETTING = 'OPENVERSE_CLIENT_ID';

/**
 * The setting that holds the client secret of a registered Openverse client.
 */
const CLIENT_SECRET_SETTING = 'OPENVERSE_CLIENT_SECRET';

/**
 * The longest one Openverse search may take, from the token to decoding the answer.
 */
const SEARCH_TIMEOUT = Duration.seconds(10);

/**
 * How long before a token expires the finder asks for a new one.
 */
const TOKEN_MARGIN_SECONDS = 60;

/**
 * The client credentials from the settings, when both are set: without them the finder searches anonymously.
 */
const CREDENTIALS = Config.all({
  id: Config.option(Config.Redacted(CLIENT_ID_SETTING)),
  secret: Config.option(Config.Redacted(CLIENT_SECRET_SETTING)),
}).pipe(
  Config.map(({ id, secret }) => {
    return Option.all({
      id,
      secret,
    });
  }),
);

/**
 * Who Openverse failures are reported for.
 */
const OPENVERSE: ProviderVoice = {
  label: 'Openverse',
  provider: 'openverse',
};

/**
 * The body of a search's answer, decoded.
 */
const searchBody = HttpIncomingMessage.schemaBodyJson(OpenverseSearchResponseSchema);

/**
 * The body of the token endpoint's answer, decoded.
 */
const tokenBody = HttpIncomingMessage.schemaBodyJson(OpenverseTokenResponseSchema);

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
 * The token of a successful answer of the token endpoint.
 */
const readToken = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  return yield* tokenBody(response).pipe(
    Effect.mapError((cause) => {
      return providerFailure(OPENVERSE, {
        cause,
        message: 'Openverse answered the token request with a response the finder cannot read',
        reason: ProviderResponseInvalid.make(),
      });
    }),
  );
});

/**
 * Openverse refused the client credentials: the settings are wrong.
 */
const credentialsRefused = () => {
  return Effect.fail(
    providerFailure(OPENVERSE, {
      message: `Openverse refused the client credentials; check ${CLIENT_ID_SETTING} and ${CLIENT_SECRET_SETTING}`,
      reason: ProviderNotConfigured.make(),
    }),
  );
};

/**
 * The token endpoint's answer: a refusal of the credentials (400, 401) is `not-configured`, a refusal to go faster
 * `rate-limited`, any other status than success `unavailable`.
 */
const readTokenAnswer = HttpClientResponse.matchStatus({
  '2xx': readToken,
  400: credentialsRefused,
  401: credentialsRefused,
  429: (response) => {
    return providerRateLimited(OPENVERSE, response);
  },
  orElse: (response) => {
    return providerRefused(OPENVERSE, response);
  },
});

/**
 * What a token request gives: the bearer token and the seconds it stays valid, or none while the credentials are not set.
 */
type TokenAnswer = Option.Option<OpenverseTokenResponse>;

/**
 * How long a token is kept: until shortly before it expires, and not at all when asking for it failed or there is none.
 */
const tokenLifetime = (exit: Exit.Exit<TokenAnswer, unknown>) => {
  return Exit.match(exit, {
    onFailure: () => {
      return Duration.zero;
    },
    onSuccess: Option.match({
      onNone: () => {
        return Duration.zero;
      },
      onSome: (token) => {
        return Duration.seconds(Number.max(0, token.expires_in - TOKEN_MARGIN_SECONDS));
      },
    }),
  });
};

/**
 * The bearer token of the registered client, when the credentials are set: asked for from the token endpoint.
 */
const requestToken = Effect.fnUntraced(function* (client: ScopedHttpClient) {
  const credentials = yield* CREDENTIALS.pipe(
    Effect.mapError((cause) => {
      return providerFailure(OPENVERSE, {
        cause,
        message: `${CLIENT_ID_SETTING} and ${CLIENT_SECRET_SETTING} must be set to a client's credentials`,
        reason: ProviderNotConfigured.make(),
      });
    }),
  );

  return yield* Option.match(credentials, {
    onNone: () => {
      return Effect.succeedNone;
    },
    onSome: ({ id, secret }) => {
      return sendToProvider(OPENVERSE, client, {
        readAnswer: readTokenAnswer,
        request: openverseTokenRequest(id, secret),
      }).pipe(Effect.scoped, Effect.asSome);
    },
  });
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
      duration: SEARCH_TIMEOUT,
      orElse: () => {
        return providerTimedOut(OPENVERSE);
      },
    }),
  );
};

/**
 * Builds the Openverse provider: an image search of the Openverse API (v1) for photographs under the licences the finder
 * can pass, on the HTTP client it is given. It searches anonymously, and as a registered client (OAuth2
 * `client_credentials`, the token kept until it nearly expires) when `OPENVERSE_CLIENT_ID` and
 * `OPENVERSE_CLIENT_SECRET` are both set. The deadline covers the whole search, and each search's responses are released
 * when it ends.
 */
const make = HttpClient.HttpClient.use((httpClient) => {
  const client = HttpClient.withScope(httpClient);

  return Effect.cachedWithTTL(requestToken(client), tokenLifetime).pipe(
    Effect.map((token): SnapshotProviderPort => {
      return {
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
