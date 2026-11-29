import { Effect, Layer, Schema } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { runOperatorProgram } from '#src/app/http/effect-boundary.ts';
import { UNCACHED_RESPONSE_OPTIONS } from '#src/app/http/error-responses.ts';
import { requireOperator } from '#src/app/http/operator-guard.ts';
import { studioRoute } from '#src/app/http/studio-route.ts';
import { type MigrationStatus, MigrationStatusSchema, SchemaMigrations } from '#src/shared/model/schema-migrations.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * Encodes a migration status as the JSON body of an operator response.
 */
const encodeStatus = Schema.encodeEffect(MigrationStatusSchema);

/**
 * Answers a migration status as uncached JSON.
 */
const statusResponse = Effect.fnUntraced(function* (status: MigrationStatus) {
  const body = yield* encodeStatus(status).pipe(Effect.orDie);

  return HttpServerResponse.jsonUnsafe(body, UNCACHED_RESPONSE_OPTIONS);
});

/**
 * Applies the pending migrations within this one request and answers the resulting status.
 */
const migrate = Effect.gen(function* () {
  yield* requireOperator();
  const migrations = yield* SchemaMigrations;

  const status = yield* migrations.migrate;

  return yield* statusResponse(status);
});

/**
 * Answers the applied and pending migrations.
 */
const migrationStatus = Effect.gen(function* () {
  yield* requireOperator();
  const migrations = yield* SchemaMigrations;

  const status = yield* migrations.status;

  return yield* statusResponse(status);
});

/**
 * The operator routes of the database schema: `POST /admin/migrate` and `GET /admin/migrations`. They take no input
 * besides the migration token and never log it.
 */
export const adminRoutes = Layer.mergeAll(
  studioRoute(studioRoutes.admin.migrate, runOperatorProgram(studioRoutes.admin.migrate.source, migrate)),
  studioRoute(studioRoutes.admin.migrations, runOperatorProgram(studioRoutes.admin.migrations.source, migrationStatus)),
);
