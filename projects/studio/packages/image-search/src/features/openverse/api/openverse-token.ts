import { Config, Duration, Effect, Exit, Function, Option } from 'effect';
import { HttpIncomingMessage } from 'effect/http';

import { openverseTokenRequest } from '#src/features/openverse/api/openverse-requests.ts';
import { type OpenverseTokenResponse, OpenverseTokenResponseSchema } from '#src/features/openverse/model/openverse-responses.ts';
import { answerTo, decodedBody, providerFailure, type ScopedHttpClient, withinProviderDeadline } from '#src/shared/lib/provider-answers.ts';
import { OPENVERSE } from '#src/shared/model/provider-voice.ts';
import { ProviderNotConfigured } from '#src/shared/model/snapshot-failures.ts';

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
 * The token of a successful answer of the token endpoint: a body that is no token answer is `invalid-response`.
 */
const readToken = decodedBody(OPENVERSE, HttpIncomingMessage.schemaBodyJson(OpenverseTokenResponseSchema), 'Openverse answered the token request with a response the finder cannot read');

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
 * The statuses of the token endpoint that refuse the credentials (400, 401): `not-configured`.
 */
const REFUSALS = {
  400: credentialsRefused,
  401: credentialsRefused,
};

/**
 * What a token request gives: the bearer token and the seconds it stays valid, or none while the credentials are not
 * set.
 */
export type TokenAnswer = Option.Option<OpenverseTokenResponse>;

/**
 * How long a token is kept: until shortly before it expires, and not at all when asking for it failed or there is none.
 */
const tokenLifetime = (exit: Exit.Exit<TokenAnswer, unknown>) => {
  return Exit.match(exit, {
    onFailure: Function.constant(Duration.zero),
    onSuccess: Option.match({
      onNone: Function.constant(Duration.zero),
      onSome: (token) => {
        return Duration.max(Duration.zero, Duration.subtract(Duration.seconds(token.expires_in), TOKEN_MARGIN));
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
    onNone: Function.constant(Effect.succeedNone),
    onSome: ({ id, secret }) => {
      return answerTo(OPENVERSE, client, {
        otherStatuses: REFUSALS,
        read: readToken,
        request: openverseTokenRequest(id, secret),
      }).pipe(Effect.asSome);
    },
  });
});

/**
 * The bearer token of the registered client, asked for once and kept until it nearly expires, or none while the
 * credentials are not set: the finder then searches anonymously. The request runs for every search waiting for it and
 * not under the deadline of any one, so it has the deadline of a search of its own: a request that hangs fails, is
 * not kept, and the next search asks again.
 */
export const cachedToken = (client: ScopedHttpClient) => {
  const request = requestToken(client).pipe(withinProviderDeadline(OPENVERSE));

  return Effect.cachedWithTTL(request, tokenLifetime);
};
