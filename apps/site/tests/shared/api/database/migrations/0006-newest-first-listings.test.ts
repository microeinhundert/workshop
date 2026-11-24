import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { indexNames } from '#tests/helpers/index-names.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';

describe('Newest-first listings migration', () => {
  it.effect('indexes the generations for the gallery and a draft’s history, newest first', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;

      const indexes = yield* indexNames(database.sql, 'generations');

      assert.includeMembers(indexes, ['generations_draft_newest', 'generations_newest']);
    });
  });
});
