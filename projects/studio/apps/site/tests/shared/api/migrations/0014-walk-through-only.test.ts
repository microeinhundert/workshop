import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { draft } from '#tests/helpers/complete-draft.ts';
import { CREATED } from '#tests/helpers/generation-records.ts';
import { memoryDatabase } from '#tests/helpers/memory-database.ts';
import { tableNames } from '#tests/helpers/table-names.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The id of the migration under test.
 */
const MIGRATION_ID = 14;

/**
 * The draft every record under test belongs to.
 */
const DRAFT = DraftIdSchema.make('draft');

/**
 * The stored group, started from the complete draft.
 */
const GROUP = {
  draftId: DRAFT,
  requestId: RequestIdSchema.make('group'),
};

/**
 * The generation mode answer of a stored Walk through and verify record.
 */
const VERIFY_ANSWER = '{"details":"Verify the result.","id":"walk_through_and_verify","label":"Walk through and verify"}';

/**
 * The automatic correction a stored record names the requested output of.
 */
const CORRECTION = '{"root":{"draftId":"draft","requestId":"request"}}';

/**
 * A row counting the bodies that still hold a correction key.
 */
const CorrectionCountSchema = Schema.Struct({
  corrections: Schema.Int,
});

/**
 * A database migrated up to the migration under test, holding a draft and a group whose composition are in Walk
 * through and verify mode with an automatic correction, and the correction attempts table; then migrated in full.
 */
const migratedRecords = Effect.gen(function* () {
  const database = yield* memoryDatabase;
  const records = userRecords(database, OWNER);

  const earlier = new SqlSchemaMigrator({
    atomically: database.atomically,
    migrations: Array.filter(SCHEMA_MIGRATIONS, ({ id }) => {
      return id < MIGRATION_ID;
    }),
    sql: database.sql,
  });

  yield* earlier.migrate;
  yield* new SqlCompositions(records).add(draft());

  const group = yield* Effect.fromResult(
    GenerationGroup.requireNewGroup({
      composition: draft(),
      now: CREATED,
      ref: GROUP,
    }),
  );

  yield* new SqlGenerations(records).claim(group);
  yield* database.sql`UPDATE drafts SET body = json_set(body, '$.answers.generationMode', json(${VERIFY_ANSWER}), '$.correction', json(${CORRECTION}))`;
  yield* database.sql`UPDATE generations SET body = json_set(body, '$.input.answers.generationMode', json(${VERIFY_ANSWER}), '$.input.correction', json(${CORRECTION}))`;
  yield* database.migrator.migrate;

  const corrections = yield* findAll({
    execute: () => {
      return database.sql`SELECT (SELECT COUNT(*) FROM drafts WHERE json_type(body, '$.correction') IS NOT NULL)
        + (SELECT COUNT(*) FROM generations WHERE json_type(body, '$.input.correction') IS NOT NULL) AS corrections`;
    },
    Request: Schema.Void,
    Result: CorrectionCountSchema,
  })();

  return {
    compositions: new SqlCompositions(records),
    corrections,
    database,
    generations: new SqlGenerations(records),
  };
});

describe('Walk through only migration', () => {
  it.effect('gives a stored draft in Walk through and verify mode the Walk through answer', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* migratedRecords;

      const stored = yield* compositions.get(DRAFT);

      const answer = Option.flatMap(stored, ({ answers }) => {
        return Option.fromUndefinedOr(answers.generationMode);
      });

      assert.deepStrictEqual(
        Option.map(answer, ({ details, id, label }) => {
          return [details, id, label];
        }),
        Option.some(['Choose the creative details step by step, then generate one image.', 'walk_through', 'Walk through']),
      );
    });
  });

  it.effect('gives the input of a stored group in Walk through and verify mode the Walk through answer', () => {
    return Effect.gen(function* () {
      const { generations } = yield* migratedRecords;

      const stored = yield* generations.get(GROUP);

      const answer = Option.flatMap(stored, ({ input }) => {
        return Option.flatMapNullishOr(Option.fromUndefinedOr(input), ({ answers }) => {
          return answers.generationMode;
        });
      });

      assert.deepStrictEqual(
        Option.map(answer, ({ id }) => {
          return id;
        }),
        Option.some('walk_through'),
      );
    });
  });

  it.effect('leaves no stored draft or input holding a correction', () => {
    return Effect.gen(function* () {
      const { corrections } = yield* migratedRecords;

      assert.deepStrictEqual(corrections, [{ corrections: 0 }]);
    });
  });

  it.effect('leaves the migrated schema without the correction attempts table', () => {
    return Effect.gen(function* () {
      const { database } = yield* migratedRecords;

      const tables = yield* tableNames(database.sql);

      assert.includeMembers(tables, ['credentials', 'drafts', 'generations', 'preview_dimensions', 'schema_migrations']);
      assert.notInclude(tables, 'correction_attempts');
    });
  });
});
