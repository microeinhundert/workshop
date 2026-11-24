import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { indexNames } from '#tests/helpers/index-names.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';

describe('Correction attempts migration', () => {
  it.effect('indexes the correction attempts by the requested output whose budget they spend', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;

      const indexes = yield* indexNames(database.sql, 'correction_attempts');

      assert.deepStrictEqual(indexes, ['correction_attempts_root']);
    });
  });
});
