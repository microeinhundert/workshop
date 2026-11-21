import { Config, Effect, Function, Option, Redacted, Schema } from 'effect';
import { Digest, Mac } from 'effect/crypto';
import { HttpServerResponse } from 'effect/http';
import { createController } from 'remix/router';

import { type EffectBoundary, runOperatorProgram } from '#src/app/http/effect-boundary.ts';
import { UNCACHED_RESPONSE_OPTIONS } from '#src/app/http/error-responses.ts';
import { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import { type MigrationStatus, MigrationStatusSchema, SchemaMigrations } from '#src/shared/model/schema-migrations.ts';
import { MigrationConfigurationError, NotFoundError } from '#src/shared/model/studio-failures.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The request header that carries the operator's migration token.
 */
const MIGRATION_TOKEN_HEADER = 'studio-migration-token';

/**
 * A usable migration token: header values reach the Worker trimmed, so a token with surrounding whitespace could never
 * match one.
 */
const MigrationTokenSchema = Schema.NonEmptyString.check(Schema.isTrimmed());

/**
 * The migration token the Worker is configured with, still redacted, or none when the operator endpoints are off (an
 * empty value counts as absent, as `ConfigProvider` reads it); a configured but unusable token is a migration
 * configuration failure.
 */
const CONFIGURED_TOKEN = Config.option(Config.schema(Schema.Redacted(MigrationTokenSchema), 'MIGRATION_TOKEN')).pipe(
  Effect.mapError((cause) => {
    return MigrationConfigurationError.make({
      cause,
      message: 'The migration endpoints need configuration',
    });
  }),
);

/**
 * Encodes a migration status as the JSON body of an operator response.
 */
const encodeStatus = Schema.encodeEffect(MigrationStatusSchema);

/**
 * The SHA-256 digest of a token's UTF-8 bytes, a fixed-length value whatever the token's length.
 */
const tokenDigest = Effect.fnUntraced(function* (token: string) {
  const digest = yield* Digest.Digest;

  return yield* digest.digest(Digest.sha256, new TextEncoder().encode(token));
});

/**
 * Whether two tokens are equal, compared in constant time over their digests so that neither their content nor their
 * lengths leak.
 */
const isSameToken = Effect.fnUntraced(function* (expected: Redacted.Redacted, received: string) {
  const expectedDigest = yield* tokenDigest(Redacted.value(expected));
  const receivedDigest = yield* tokenDigest(received);

  return Mac.timingSafeEqual(expectedDigest, receivedDigest);
});

/**
 * Admits only a request whose migration token header matches the configured token.
 */
const requireToken = (configured: Redacted.Redacted, request: Request) => {
  const received = request.headers.get(MIGRATION_TOKEN_HEADER) ?? '';

  return isSameToken(configured, received).pipe(
    Effect.filterOrFail(Function.identity, () => {
      return AuthenticationError.make({
        message: 'A valid migration token is required',
      });
    }),
    Effect.asVoid,
  );
};

/**
 * Admits only a request carrying the configured migration token. Without a configured token the endpoints do not
 * exist, and with an unusable one they fail as misconfigured; the hosting platform admits the request only with the Sites bypass token or a signed-in user before that.
 */
const requireOperator = Effect.fnUntraced(function* (request: Request) {
  const configured = yield* CONFIGURED_TOKEN;

  if (Option.isNone(configured)) {
    return yield* NotFoundError.make({
      message: 'Not found',
    });
  }

  return yield* requireToken(configured.value, request);
});

/**
 * Answers a migration status as uncached JSON.
 */
const statusResponse = Effect.fnUntraced(function* (status: MigrationStatus) {
  const body = yield* encodeStatus(status).pipe(Effect.orDie);

  return HttpServerResponse.toWeb(HttpServerResponse.jsonUnsafe(body, UNCACHED_RESPONSE_OPTIONS));
});

/**
 * Applies the pending migrations within this one request and answers the resulting status.
 */
const migrate = Effect.fnUntraced(function* (request: Request) {
  yield* requireOperator(request);
  const migrations = yield* SchemaMigrations;

  const status = yield* migrations.migrate;

  return yield* statusResponse(status);
});

/**
 * Answers the applied and pending migrations.
 */
const migrationStatus = Effect.fnUntraced(function* (request: Request) {
  yield* requireOperator(request);
  const migrations = yield* SchemaMigrations;

  const status = yield* migrations.status;

  return yield* statusResponse(status);
});

/**
 * The operator endpoints of the database schema: `POST /admin/migrate` and `GET /admin/migrations`. They take no
 * input besides the migration token and never log it.
 */
export const adminController = (boundary: EffectBoundary) => {
  return createController(studioRoutes.admin, {
    actions: {
      migrate: ({ request }) => {
        return runOperatorProgram(
          boundary,
          {
            request,
            route: 'admin/migrate',
          },
          migrate(request),
        );
      },
      migrations: ({ request }) => {
        return runOperatorProgram(
          boundary,
          {
            request,
            route: 'admin/migrations',
          },
          migrationStatus(request),
        );
      },
    },
  });
};
