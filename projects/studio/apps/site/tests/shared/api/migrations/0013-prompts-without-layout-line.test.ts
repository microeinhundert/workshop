import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED } from '#tests/helpers/generation-records.ts';
import { memoryDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The id of the migration under test.
 */
const MIGRATION_ID = 13;

/**
 * The stored generation.
 */
const GENERATION = {
  draftId: DraftIdSchema.make('draft'),
  requestId: RequestIdSchema.make('request'),
};

/**
 * The prompt text the stored generation was sent, its edit instructions last.
 */
const PROMPT = 'Edit <ref_image_0> (image 1) directly.\n\nA woman beside an otter.\n\nCreate <person_1> in its target box: A woman.';

/**
 * The layout line a prompt ended with: a single new person row as JSON, keyed as FLUX's bounding boxes, on the grid.
 */
const LAYOUT_LINE = '[{"desc":"A woman.","from":null,"id":"person_1","src_bbox":null,"tgt_bbox":[100,300,900,700]}]';

/**
 * The prompt a generation stored, once it is in a database migrated in full from the one before the migration under
 * test.
 */
const migratedPrompt = Effect.fnUntraced(function* (submittedPrompt: string) {
  const database = yield* memoryDatabase;
  const generations = new SqlGenerations(userRecords(database, OWNER));

  const earlier = new SqlSchemaMigrator({
    atomically: database.atomically,
    migrations: Array.filter(SCHEMA_MIGRATIONS, ({ id }) => {
      return id < MIGRATION_ID;
    }),
    sql: database.sql,
  });

  yield* earlier.migrate;
  yield* generations.claim(
    Generation.make({
      ...GENERATION,
      created: CREATED,
      resolution: '2k',
      status: 'Ready',
      submittedPrompt,
    }),
  );
  yield* database.migrator.migrate;

  const stored = yield* generations.get(GENERATION);

  return Option.flatMap(stored, (record) => {
    return Option.fromUndefinedOr(record.submittedPrompt);
  });
});

describe('Prompts without layout line migration', () => {
  it.effect('keeps the text of a stored prompt without the layout line it ended with', () => {
    return Effect.gen(function* () {
      const prompt = yield* migratedPrompt(`${PROMPT}\n${LAYOUT_LINE}`);

      assert.deepStrictEqual(prompt, Option.some(PROMPT));
    });
  });

  it.effect('keeps a stored prompt without a layout line as it is', () => {
    return Effect.gen(function* () {
      const prompt = yield* migratedPrompt(PROMPT);

      assert.deepStrictEqual(prompt, Option.some(PROMPT));
    });
  });
});
