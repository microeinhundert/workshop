import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import { DraftIdSchema, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The group whose members the statement reads.
 */
const GROUP = GenerationRefSchema.make({
  draftId: DraftIdSchema.make('draft'),
  requestId: RequestIdSchema.make('group'),
});

/**
 * A step of the plan SQLite makes for a statement.
 */
const PlanStepSchema = Schema.Struct({
  detail: Schema.String,
});

describe('The statement that reads the members of a group', () => {
  it.effect('searches the group by its index and sorts none of its rows', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;
      const groups = new SqlGenerationGroups(userRecords(database, OWNER));

      const steps = yield* findAll({
        execute: () => {
          return database.sql`EXPLAIN QUERY PLAN ${groups.memberSelection(GROUP)}`;
        },
        Request: Schema.Void,
        Result: PlanStepSchema,
      })();

      const details = Array.map(steps, ({ detail }) => {
        return detail;
      });

      assert.deepStrictEqual(details, [
        'SEARCH generations USING INDEX generations_group_members (user_id=? AND draft_id=? AND group_id=?)',
      ]);
    });
  });
});
