import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { draft } from '#tests/helpers/complete-draft.ts';
import { memoryDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The id of the migration under test.
 */
const MIGRATION_ID = 15;

/**
 * A draft's stored claim: its request and the time it was made, if any.
 */
const ClaimSchema = Schema.Struct({
  claimedAt: Schema.NullOr(Schema.String),
  id: Schema.String,
  updated: Schema.String,
});

/**
 * A stored claim time as the test compares it: the draft's own update time by a name, any other time as it is.
 */
const stampOf = ({ claimedAt, updated }: typeof ClaimSchema.Type) => {
  if (claimedAt === updated) {
    return 'the draft’s update time';
  }

  return claimedAt;
};

/**
 * A database migrated up to the migration under test, holding a draft whose claim has no time, as a stored group claim
 * has, one whose claim has its time, and one with no claim.
 */
const storedClaims = Effect.gen(function* () {
  const database = yield* memoryDatabase;

  const earlier = new SqlSchemaMigrator({
    atomically: database.atomically,
    migrations: Array.filter(SCHEMA_MIGRATIONS, ({ id }) => {
      return id < MIGRATION_ID;
    }),
    sql: database.sql,
  });

  yield* earlier.migrate;

  const compositions = new SqlCompositions(userRecords(database, OWNER));
  yield* compositions.add(draft());
  yield* database.sql`UPDATE drafts SET body = json_remove(json_set(body, '$.lastJob', 'group-request'), '$.claimedAt')`;
  yield* database.sql`INSERT INTO drafts (user_id, id, body) SELECT user_id, 'timed', json_set(body, '$.id', 'timed', '$.claimedAt', '2025-06-01T00:00:00.000Z') FROM drafts`;
  yield* database.sql`INSERT INTO drafts (user_id, id, body) SELECT user_id, 'unclaimed', json_remove(json_set(body, '$.id', 'unclaimed'), '$.lastJob', '$.claimedAt') FROM drafts WHERE id NOT IN ('timed', 'unclaimed')`;

  return database;
});

describe('Claim times migration', () => {
  it.effect('gives a stored claim without a time one that reads as old, and leaves the others as they are', () => {
    return Effect.gen(function* () {
      const database = yield* storedClaims;
      yield* database.migrator.migrate;

      const claims = yield* findAll({
        execute: () => {
          return database.sql`SELECT id, json_extract(body, '$.claimedAt') AS claimedAt, json_extract(body, '$.updated') AS updated FROM drafts ORDER BY id`;
        },
        Request: Schema.Void,
        Result: ClaimSchema,
      })();

      const stamped = Array.map(claims, (claim) => {
        return {
          claimedAt: stampOf(claim),
          id: claim.id,
        };
      });

      assert.deepStrictEqual(stamped, [
        {
          claimedAt: 'the draft’s update time',
          id: 'draft',
        },
        {
          claimedAt: '2025-06-01T00:00:00.000Z',
          id: 'timed',
        },
        {
          claimedAt: null,
          id: 'unclaimed',
        },
      ]);
    });
  });
});
