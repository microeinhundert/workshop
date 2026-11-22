import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { indexNames } from '#tests/helpers/index-names.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';

describe('Newest-first listings migration', () => {
  it.effect('indexes the generations for the newest-first listings, favorites and group members', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;

      const indexes = yield* indexNames(database.sql, 'generations');

      assert.deepStrictEqual(indexes, ['generations_draft_newest', 'generations_favorites', 'generations_group_members', 'generations_newest']);
    });
  });
});
