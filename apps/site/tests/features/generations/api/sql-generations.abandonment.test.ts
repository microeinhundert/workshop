import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Effect, Option } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { generation } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The owner's generation repository on a fresh migrated database.
 */
const ownerGenerations = Effect.gen(function* () {
  const database = yield* migratedDatabase;

  return new SqlGenerations(userRecords(database, OWNER));
});

/**
 * The stored status of the test generation.
 */
const storedStatus = Effect.fnUntraced(function* (generations: SqlGenerations) {
  const stored = yield* generations.get(generation('Unknown').ref);

  return Option.map(stored, (record) => {
    return record.status;
  });
});

describe('SQL generation repository, abandoned submissions', () => {
  it.effect('replaces a record that is still submitting', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(generation('Submitting'));

      const isReplaced = yield* generations.saveIfSubmitting(generation('Unknown'));
      const status = yield* storedStatus(generations);

      assert.isTrue(isReplaced);
      assertSome(status, 'Unknown');
    });
  });

  it.effect('keeps an outcome saved meanwhile', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(generation('Submitting'));
      yield* generations.save(generation('Pending'));

      const isReplaced = yield* generations.saveIfSubmitting(generation('Unknown'));
      const status = yield* storedStatus(generations);

      assert.isFalse(isReplaced);
      assertSome(status, 'Pending');
    });
  });
});
