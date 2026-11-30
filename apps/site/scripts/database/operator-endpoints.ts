import { Config, Duration, Effect, Function, Match, pipe, Redacted, String } from 'effect';
import { Headers, HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { OperatorRequestFailed } from '#scripts/database/operator-request-failed.ts';
import { AdminRoute } from '#src/shared/model/routes/admin-route.ts';
import { MigrationStatusSchema } from '#src/shared/model/schema-migrations.ts';

/**
 * Where `vp dev` serves the local Site unless `STUDIO_LOCAL_URL` names another address.
 */
const LOCAL_URL = 'http://localhost:5173';

/**
 * How long an operator request may take, a migration included, before the command gives up on the Site.
 */
const REQUEST_LIMIT = Duration.minutes(1);

/**
 * Header names whose values never appear in traces, logs or failures: Effect's defaults plus the Sites bypass token
 * and the migration token every operator request carries.
 */
const REDACTED_HEADER_NAMES = [...Headers.CurrentRedactedNames.defaultValue(), 'oai-sites-authorization', 'studio-migration-token'];

/**
 * Which Site a command addresses: the local preview `vp dev` serves, or the hosted Site.
 */
export type SiteTarget = 'hosted' | 'local';

/**
 * The base URL of a Site and the headers that admit an operator request to it.
 */
interface OperatorAccess {
  readonly headers: {
    readonly [key: string]: string;
  };
  readonly url: string;
}

/**
 * The authentication scheme Sites expects in `OAI-Sites-Authorization`, and the scheme a token may already carry.
 */
const BEARER_SCHEME = /^Bearer\s+/iu;

/**
 * The `OAI-Sites-Authorization` value for the bypass token from `get_site`: the token as a Bearer credential, whether
 * `STUDIO_SITES_BYPASS_TOKEN` holds the token alone or already names its scheme.
 */
const sitesAuthorization = (bypass: Redacted.Redacted) => {
  return `Bearer ${pipe(Redacted.value(bypass), String.replace(BEARER_SCHEME, ''))}`;
};

/**
 * The migration token both Sites require, read from `MIGRATION_TOKEN`.
 */
const MIGRATION_TOKEN = Config.Redacted('MIGRATION_TOKEN');

/**
 * The local Site: the `vp dev` server and its `.env` migration token.
 */
const localAccess = Effect.gen(function* () {
  const url = yield* Config.String('STUDIO_LOCAL_URL').pipe(Config.withDefault(LOCAL_URL));
  const token = yield* MIGRATION_TOKEN;

  const access: OperatorAccess = {
    headers: {
      'studio-migration-token': Redacted.value(token),
    },
    url,
  };

  return access;
});

/**
 * The hosted Site: its URL, the Sites bypass token that passes its sign-in wall and its migration token.
 */
const hostedAccess = Effect.gen(function* () {
  const url = yield* Config.String('STUDIO_SITE_URL');
  const bypass = yield* Config.Redacted('STUDIO_SITES_BYPASS_TOKEN');
  const token = yield* MIGRATION_TOKEN;

  const access: OperatorAccess = {
    headers: {
      'oai-sites-authorization': sitesAuthorization(bypass),
      'studio-migration-token': Redacted.value(token),
    },
    url,
  };

  return access;
});

/**
 * The access to the targeted Site, read from the environment.
 */
const operatorAccess = (target: SiteTarget) => {
  return Match.value(target).pipe(Match.when('hosted', Function.constant(hostedAccess)), Match.when('local', Function.constant(localAccess)), Match.exhaustive);
};

/**
 * A failure of the settings, the HTTP exchange or the decoding of an operator request, as the one failure the
 * command line prints.
 */
const requestFailed = (cause: { readonly message: string }) => {
  return OperatorRequestFailed.make({
    message: `The operator request failed: ${cause.message}`,
  });
};

/**
 * The failure of an operator request the Site did not answer within the request limit.
 */
const requestTimedOut = () => {
  return Effect.fail(
    OperatorRequestFailed.make({
      message: `The Site did not answer within ${Duration.format(REQUEST_LIMIT)}`,
    }),
  );
};

/**
 * Decodes the JSON migration status an operator endpoint answers with.
 */
const statusBody = HttpClientResponse.schemaBodyJson(MigrationStatusSchema);

/**
 * Sends one operator request to the targeted Site and decodes the migration status it answers with,
 * within the request limit and with its secret headers redacted.
 */
const operatorRequest = Effect.fn('operatorRequest')(
  function* (target: SiteTarget, request: HttpClientRequest.HttpClientRequest) {
    const access = yield* operatorAccess(target);
    const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk);

    const response = yield* client.execute(request.pipe(HttpClientRequest.prependUrl(access.url), HttpClientRequest.setHeaders(access.headers)));

    return yield* statusBody(response);
  },
  Effect.mapError(requestFailed),
  Effect.timeoutOrElse({
    duration: REQUEST_LIMIT,
    orElse: requestTimedOut,
  }),
  Effect.provideService(Headers.CurrentRedactedNames, REDACTED_HEADER_NAMES),
);

/**
 * Asks the targeted Site to apply its pending migrations, within that one request, and answers the resulting status.
 */
export const migrateSite = (target: SiteTarget) => {
  return operatorRequest(target, HttpClientRequest.post(AdminRoute.print(AdminRoute.Migrate())));
};

/**
 * Reads the applied and pending migrations of the targeted Site.
 */
export const siteMigrationStatus = (target: SiteTarget) => {
  return operatorRequest(target, HttpClientRequest.get(AdminRoute.print(AdminRoute.Migrations())));
};
