import { Effect, Layer } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { runOperatorProgram } from '#src/app/http/effect-boundary.ts';
import { UNCACHED_RESPONSE_OPTIONS } from '#src/app/http/error-responses.ts';
import { authorizeOperator } from '#src/app/http/operator-guard.ts';
import { studioEndpoints, studioRoute } from '#src/app/http/studio-route.ts';
import { type MigrationStatus, MigrationStatusSchema, SchemaMigrations } from '#src/shared/model/schema-migrations.ts';

/**
 * Encodes a migration status as the JSON body of an operator response.
 */
const statusJson = HttpServerResponse.schemaJson(MigrationStatusSchema);

/**
 * Answers a migration status as uncached JSON.
 */
const statusResponse = Effect.fnUntraced(function* (status: MigrationStatus) {
  return yield* statusJson(status, UNCACHED_RESPONSE_OPTIONS);
}, Effect.orDie);

/**
 * Applies the pending migrations within this one request and answers the resulting status.
 */
const migrate = Effect.gen(function* () {
  yield* authorizeOperator();
  const schemaMigrations = yield* SchemaMigrations;

  const status = yield* schemaMigrations.migrate;

  return yield* statusResponse(status);
});

/**
 * Answers the applied and pending migrations.
 */
const migrationStatus = Effect.gen(function* () {
  yield* authorizeOperator();
  const schemaMigrations = yield* SchemaMigrations;

  const status = yield* schemaMigrations.status;

  return yield* statusResponse(status);
});

/**
 * The operator routes of the database schema: `POST /admin/migrate` and `GET /admin/migrations`. They take no input
 * besides the migration token and never log it.
 */
export const adminRoutes = Layer.mergeAll(
  studioRoute(studioEndpoints.admin.migrate, runOperatorProgram(studioEndpoints.admin.migrate.route.path, migrate)),
  studioRoute(studioEndpoints.admin.migrations, runOperatorProgram(studioEndpoints.admin.migrations.route.path, migrationStatus)),
);
