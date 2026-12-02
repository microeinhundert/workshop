import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { tableNames } from '#tests/helpers/table-names.ts';

describe('Snapshot choices migration', () => {
  it.effect('adds the tables of the favorites, the rejections and the search defaults', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;

      const tables = yield* tableNames(database.sql);

      assert.includeMembers(tables, ['snapshot_favorites', 'snapshot_preferences', 'snapshot_rejections']);
    });
  });
});
