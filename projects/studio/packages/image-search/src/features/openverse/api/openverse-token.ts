import { Config, Duration, Effect, Exit, Option } from 'effect';
import { HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { OPENVERSE } from '#src/features/openverse/api/openverse-answers.ts';
import { openverseTokenRequest } from '#src/features/openverse/api/openverse-requests.ts';
import { type OpenverseTokenResponse, OpenverseTokenResponseSchema } from '#src/features/openverse/model/openverse-responses.ts';
import { providerFailure, providerRateLimited, providerRefused, type ScopedHttpClient, sendToProvider } from '#src/shared/lib/provider-answers.ts';
import { ProviderNotConfigured, ProviderResponseInvalid } from '#src/shared/model/snapshot-failures.ts';

/**
 * The setting that holds the client id of a registered Openverse client.
 */
const CLIENT_ID_SETTING = 'OPENVERSE_CLIENT_ID';

/**
 * The setting that holds the client secret of a registered Openverse client.
 */
const CLIENT_SECRET_SETTING = 'OPENVERSE_CLIENT_SECRET';

/**
 * How long before a token expires the finder asks for a new one.
 */
const TOKEN_MARGIN = Duration.seconds(60);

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
 * The body of the token endpoint's answer, decoded.
 */
const tokenBody = HttpIncomingMessage.schemaBodyJson(OpenverseTokenResponseSchema);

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
export type TokenAnswer = Option.Option<OpenverseTokenResponse>;

/**
 * How long a token is kept: until shortly before it expires, and not at all when asking for it failed or there is none.
 */
export const tokenLifetime = (exit: Exit.Exit<TokenAnswer, unknown>) => {
  return Exit.match(exit, {
    onFailure: () => {
      return Duration.zero;
    },
    onSuccess: Option.match({
      onNone: () => {
        return Duration.zero;
      },
      onSome: (token) => {
        return Duration.max(Duration.zero, Duration.subtract(Duration.seconds(token.expires_in), TOKEN_MARGIN));
      },
    }),
  });
};

/**
 * The bearer token of the registered client, when the credentials are set: asked for from the token endpoint.
 */
export const requestToken = Effect.fnUntraced(function* (client: ScopedHttpClient) {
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
 * The bearer token of the registered client, asked for once and kept until it nearly expires, or none while the
 * credentials are not set: the finder then searches anonymously.
 */
export const cachedToken = (client: ScopedHttpClient) => {
  return Effect.cachedWithTTL(requestToken(client), tokenLifetime);
};
