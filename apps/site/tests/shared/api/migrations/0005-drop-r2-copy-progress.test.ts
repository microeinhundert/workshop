import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { tableNames } from '#tests/helpers/table-names.ts';

describe('Drop R2 copy progress migration', () => {
  it.effect('leaves the migrated schema with the record and correction tables and the migration ledger', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;

      const tables = yield* tableNames(database.sql);

      assert.includeMembers(tables, ['correction_attempts', 'credentials', 'drafts', 'generations', 'preview_dimensions', 'schema_migrations']);
      assert.notInclude(tables, 'r2_copy_progress');
    });
  });
});
