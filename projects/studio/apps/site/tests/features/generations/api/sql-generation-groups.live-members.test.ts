import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { liveGenerationRows } from '#src/shared/api/database/live-generation-rows.ts';
import { DraftIdSchema, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The group the generated members belong to.
 */
const GROUP = GenerationRefSchema.make({
  draftId: DraftIdSchema.make('draft'),
  requestId: RequestIdSchema.make('group'),
});

/**
 * The status of each member of a generated group.
 */
const MemberStatuses = Schema.Array(GenerationStatusSchema).check(Schema.isMaxLength(12));

/**
 * The count a statement answers.
 */
const CountSchema = Schema.Struct({
  count: Schema.Int,
});

/**
 * A member of the group in the given status, numbered by its place among the members.
 */
const memberOf = (status: typeof GenerationStatusSchema.Type, index: number) => {
  return Generation.make({
    created: CREATED,
    draftId: GROUP.draftId,
    groupId: GROUP.requestId,
    requestId: RequestIdSchema.make(`member-${index}`),
    resolution: '2k',
    status,
  });
};

describe('The live members of a group', () => {
  it.effect.prop(
    'count the same in the group a submission reads and in the statement that claims a member',
    {
      statuses: MemberStatuses,
    },
    ({ statuses }) => {
      return Effect.gen(function* () {
        const database = yield* migratedDatabase;
        const records = userRecords(database, OWNER);
        const generations = new SqlGenerations(records);
        const groups = new SqlGenerationGroups(records);

        yield* Effect.forEach(
          statuses,
          (status, index) => {
            return generations.claim(memberOf(status, index));
          },
          {
            concurrency: 1,
            discard: true,
          },
        );

        const members = yield* groups.members(GROUP);

        const rows = yield* findAll({
          execute: () => {
            return database.sql`SELECT COUNT(*) AS count FROM generations WHERE group_id = ${GROUP.requestId} AND ${liveGenerationRows(database.sql)}`;
          },
          Request: Schema.Void,
          Result: CountSchema,
        })();

        const row = yield* Effect.fromOption(Array.head(rows));

        const live = Array.filter(members, (member) => {
          return !member.isDeleted;
        });

        assert.strictEqual(row.count, Array.length(live));
      });
    },
  );
});
