import { Config, Duration, Effect, Option, Redacted, type Schema, Stream, String } from 'effect';
import { Headers, HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { OperatorRequestFailed } from '#scripts/database/operator-request-failed.ts';
import { R2CopyProgressSchema } from '#src/app/r2-copy/model/r2-copy-progress.ts';
import { addDeletionPage, EMPTY_DELETION_RUN, type R2DeletionPage, R2DeletionPageSchema, type R2DeletionQuery } from '#src/app/r2-copy/model/r2-record-deletion.ts';
import { MigrationStatusSchema } from '#src/shared/model/schema-migrations.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * Where `vp dev` serves the local Site unless `STUDIO_LOCAL_URL` names another address.
 */
const LOCAL_URL = 'http://localhost:5173';

/**
 * How long an operator request may take, a migration or a page of the R2 copy included, before the command gives up
 * on the Site.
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
  readonly headers: Readonly<Record<string, string>>;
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
  return `Bearer ${String.replace(BEARER_SCHEME, '')(Redacted.value(bypass))}`;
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

  return {
    headers: {
      'studio-migration-token': Redacted.value(token),
    },
    url,
  } satisfies OperatorAccess;
});

/**
 * The hosted Site: its URL, the Sites bypass token that passes its sign-in wall and its migration token.
 */
const hostedAccess = Effect.gen(function* () {
  const url = yield* Config.String('STUDIO_SITE_URL');
  const bypass = yield* Config.Redacted('STUDIO_SITES_BYPASS_TOKEN');
  const token = yield* MIGRATION_TOKEN;

  return {
    headers: {
      'oai-sites-authorization': sitesAuthorization(bypass),
      'studio-migration-token': Redacted.value(token),
    },
    url,
  } satisfies OperatorAccess;
});

/**
 * The access to the targeted Site, read from the environment.
 */
const operatorAccess = (target: SiteTarget) => {
  if (target === 'hosted') {
    return hostedAccess;
  }

  return localAccess;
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
 * Sends one operator request to the targeted Site and decodes the JSON it answers with through the endpoint's schema,
 * within the request limit and with its secret headers redacted.
 */
const operatorRequest = Effect.fn('operatorRequest')(
  function* <Body, Encoded>(target: SiteTarget, request: HttpClientRequest.HttpClientRequest, schema: Schema.Codec<Body, Encoded>) {
    const access = yield* operatorAccess(target);
    const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk);

    const response = yield* client.execute(request.pipe(HttpClientRequest.prependUrl(access.url), HttpClientRequest.setHeaders(access.headers)));

    return yield* HttpClientResponse.schemaBodyJson(schema)(response);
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
  return operatorRequest(target, HttpClientRequest.post(studioRoutes.admin.migrate.href()), MigrationStatusSchema);
};

/**
 * Reads the applied and pending migrations of the targeted Site.
 */
export const siteMigrationStatus = (target: SiteTarget) => {
  return operatorRequest(target, HttpClientRequest.get(studioRoutes.admin.migrations.href()), MigrationStatusSchema);
};

/**
 * Asks the targeted Site to copy its R2 records into its database, one bounded page per request, until it reports
 * the copy done, and answers the finished progress. Each page persists its cursor on the Site, so a run that stops
 * resumes where it stopped, and a run after the copy finished changes nothing.
 */
export const copySiteR2Records = (target: SiteTarget) => {
  return operatorRequest(target, HttpClientRequest.post(studioRoutes.r2Copy.copy.href()), R2CopyProgressSchema).pipe(
    Effect.repeat({
      until: (progress) => {
        return progress.isDone;
      },
    }),
  );
};

/**
 * Asks the targeted Site for the deletion page the query names.
 */
const deletionPage = (target: SiteTarget, query: R2DeletionQuery) => {
  const request = HttpClientRequest.post(studioRoutes.r2Copy.deleteRecords.href()).pipe(HttpClientRequest.setUrlParams(query));

  return operatorRequest(target, request, R2DeletionPageSchema);
};

/**
 * The query of the page after the given one while the listing goes on.
 */
const nextDeletionQuery = (query: R2DeletionQuery, page: R2DeletionPage) => {
  return Option.map(Option.fromUndefinedOr(page.nextCursor), (cursor): R2DeletionQuery => {
    return {
      cursor,
      mode: query.mode,
    };
  });
};

/**
 * Lists the R2 JSON records of the targeted Site page by page, deleting each page's records when the mode is
 * `delete`, and answers the whole run: its record keys and their counts by kind. Image keys are never listed or
 * deleted.
 */
export const siteR2RecordDeletion = (target: SiteTarget, mode: R2DeletionQuery['mode']) => {
  const firstPage: R2DeletionQuery = {
    mode,
  };

  const pages = Stream.paginate(firstPage, (query) => {
    return Effect.map(deletionPage(target, query), (page) => {
      return [[page], nextDeletionQuery(query, page)] as const;
    });
  });

  return Stream.runFold(
    pages,
    () => {
      return EMPTY_DELETION_RUN;
    },
    addDeletionPage,
  );
};
