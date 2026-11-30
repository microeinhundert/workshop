import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { tableNames } from '#tests/helpers/table-names.ts';

describe('Snapshot collections migration', () => {
  it.effect('adds the tables of the collections and of the snapshots in them', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;

      const tables = yield* tableNames(database.sql);

      assert.includeMembers(tables, ['snapshot_collection_members', 'snapshot_collections']);
    });
  });
});
