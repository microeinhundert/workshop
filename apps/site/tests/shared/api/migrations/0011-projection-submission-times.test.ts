import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { emptyGroup, generation } from '#tests/helpers/generation-records.ts';
import { memoryDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The id of the migration under test.
 */
const MIGRATION_ID = 11;

/**
 * A database migrated up to the migration under test, holding a ready group whose stored projection names no
 * submission times, with the migrator of every migration.
 */
const groupWithoutSubmissionTimes = Effect.gen(function* () {
  const database = yield* memoryDatabase;

  const earlier = new SqlSchemaMigrator({
    atomically: database.atomically,
    migrations: Array.filter(SCHEMA_MIGRATIONS, ({ id }) => {
      return id < MIGRATION_ID;
    }),
    sql: database.sql,
  });

  yield* earlier.migrate;
  yield* new SqlGenerations(userRecords(database, OWNER)).save(emptyGroup().observe([generation('Ready')]));
  yield* database.sql`UPDATE generations SET body = json_remove(body, '$.projection.submittedAt') WHERE kind = 'group'`;

  return database;
});

describe('Projection submission times migration', () => {
  it.effect('gives a stored group projection without submission times an empty list of them, so the group lists', () => {
    return Effect.gen(function* () {
      const database = yield* groupWithoutSubmissionTimes;
      yield* database.migrator.migrate;

      const page = yield* new SqlGenerations(userRecords(database, OWNER)).listGroups({});

      const card = yield* firstOf(page.items);
      assert.strictEqual(card.status, 'Ready');
    });
  });
});
