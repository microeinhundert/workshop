import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { draft } from '#tests/helpers/complete-draft.ts';
import { CREATED, generation } from '#tests/helpers/generation-records.ts';
import { memoryDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The id of the migration under test.
 */
const MIGRATION_ID = 12;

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
 * The stored individual generation.
 */
const GENERATION = {
  draftId: DRAFT,
  requestId: RequestIdSchema.make('request'),
};

/**
 * A database migrated up to the migration under test, holding a draft at the 1.5k tier, a generation at the 768
 * square tier and a group, with the composition it started from, at the input's pixel count; then migrated in full.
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
  yield* new SqlGenerations(records).claim(generation('Ready'));
  yield* database.sql`UPDATE drafts SET body = json_set(body, '$.resolution', '1.5k')`;
  yield* database.sql`UPDATE generations SET body = json_set(body, '$.resolution', '768sq') WHERE kind = 'generation'`;
  yield* database.sql`UPDATE generations SET body = json_set(body, '$.resolution', 'match_input', '$.input.resolution', 'match_input') WHERE kind = 'group'`;
  yield* database.migrator.migrate;

  return {
    compositions: new SqlCompositions(records),
    generations: new SqlGenerations(records),
  };
});

describe('FLUX 3.1 Image resolutions migration', () => {
  it.effect('gives a draft at the 1.5k tier two megapixels', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* migratedRecords;

      const stored = yield* compositions.get(DRAFT);

      assert.deepStrictEqual(
        Option.map(stored, ({ resolution }) => {
          return resolution;
        }),
        Option.some('2MP'),
      );
    });
  });

  it.effect('gives a generation at the 768 square tier the smallest megapixel tier', () => {
    return Effect.gen(function* () {
      const { generations } = yield* migratedRecords;

      const stored = yield* generations.get(GENERATION);

      assert.deepStrictEqual(
        Option.map(stored, ({ resolution }) => {
          return resolution;
        }),
        Option.some('1MP'),
      );
    });
  });

  it.effect('gives a group at the input pixel count, and its composition, the first image pixel count', () => {
    return Effect.gen(function* () {
      const { generations } = yield* migratedRecords;

      const stored = yield* generations.get(GROUP);

      const resolutions = Option.flatMap(stored, ({ input, resolution }) => {
        return Option.map(Option.fromUndefinedOr(input), (composition) => {
          return [resolution, composition.resolution];
        });
      });

      assert.deepStrictEqual(resolutions, Option.some(['match_first_image', 'match_first_image']));
    });
  });
});
