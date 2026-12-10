import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { AdminRoute } from '#src/shared/model/routes/server-route.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { MigrationStatusSchema } from '#src/shared/model/schema-migrations.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { MIGRATION_TOKEN, type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Decodes the migration status an operator endpoint answers with.
 */
const decodeStatus = Schema.decodeEffect(Schema.fromJsonString(MigrationStatusSchema));

/**
 * Asks the Worker to migrate its database, as `studio-db migrate` does, with the given migration token.
 */
const migrate = (fixture: Studio, token = MIGRATION_TOKEN) => {
  return fixture.request(AdminRoute.print(AdminRoute.Migrate()), {
    headers: {
      'studio-migration-token': token,
    },
    method: 'POST',
    requestOrigin: null,
    user: null,
  });
};

describe('Schema migrations', () => {
  it.effect('applies every pending migration for an operator with the migration token', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      const response = yield* migrate(fixture);

      assert.strictEqual(response.status, 200);
      const text = yield* responseText(response);
      const status = yield* decodeStatus(text);

      assert.deepStrictEqual(status.pending, []);
    });
  });

  it.effect('rejects a migration token of another length than the configured one', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      const response = yield* migrate(fixture, 'wrong-token');

      assert.strictEqual(response.status, 401);
      assert.lengthOf((yield* fixture.database.migrator.status).applied, 0);
    });
  });

  it.effect('rejects a migration token of the configured length with other content', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      const response = yield* migrate(fixture, 'test-migration-tokem');

      assert.strictEqual(response.status, 401);
      assert.lengthOf((yield* fixture.database.migrator.status).applied, 0);
    });
  });

  it.effect('answers the operator endpoints with 404 when the configured migration token is empty', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
        migrationToken: '',
      });

      const response = yield* migrate(fixture);

      assert.strictEqual(response.status, 404);
    });
  });

  it.effect('answers the operator endpoints with 500 when the configured migration token is unusable', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
        migrationToken: ` ${MIGRATION_TOKEN} `,
      });

      const response = yield* migrate(fixture);

      assert.strictEqual(response.status, 500);
      assert.lengthOf((yield* fixture.database.migrator.status).applied, 0);
    });
  });

  it.effect('reports the pending migrations to an operator', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      const response = yield* fixture.get(AdminRoute.print(AdminRoute.Migrations()), {
        headers: {
          'studio-migration-token': MIGRATION_TOKEN,
        },
        user: null,
      });

      const text = yield* responseText(response);
      const status = yield* decodeStatus(text);

      assert.lengthOf(status.applied, 0);
      assert.isNotEmpty(status.pending);
    });
  });

  it.effect('answers pages with 503 while migrations are pending', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      const response = yield* fixture.get(StudioRoute.print(StudioRoute.Library()));

      assert.strictEqual(response.status, 503);
    });
  });

  it.effect('answers MCP tools with a typed updating failure while migrations are pending', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      const failure = yield* fixture.toolError('compose_generations');

      assert.include(failure.message, 'updating');
    });
  });

  it.effect('serves pages once the operator migrated the database', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        isMigrated: false,
      });

      yield* migrate(fixture);

      const response = yield* fixture.get(StudioRoute.print(StudioRoute.Library()));

      assert.strictEqual(response.status, 200);
    });
  });
});
