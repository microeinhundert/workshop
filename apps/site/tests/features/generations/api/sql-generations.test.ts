import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { SaveOutcomeSchema, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, generation } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';

/**
 * When the generations in these tests are deleted.
 */
const DELETED = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * The owner's generation repository on a fresh migrated database.
 */
const ownerGenerations = Effect.gen(function* () {
  const database = yield* migratedDatabase;

  return new SqlGenerations(database.sql, OWNER);
});

/**
 * A pending generation of one draft under the given request id.
 */
const pendingRequest = (draftId: string, requestId: string) => {
  return Generation.make({
    created: CREATED,
    draftId: IdentifierSchema.make(draftId),
    requestId: IdentifierSchema.make(requestId),
    resolution: '2k',
    status: 'Pending',
  });
};

describe('SQL generation repository', () => {
  it.effect('lets only the first claim of a request id win', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const first = yield* generations.claim(generation('Submitting'));
      const second = yield* generations.claim(generation('Pending'));

      assert.isTrue(first);
      assert.isFalse(second);

      const stored = yield* generations.get(generation('Pending').ref);

      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Submitting',
      );
    });
  });

  it.effect('replaces a live record on save', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(generation('Submitting'));

      const outcome = yield* generations.save(generation('Ready'));

      assert.deepStrictEqual(outcome, WRITTEN);

      const stored = yield* generations.get(generation('Ready').ref);

      assertSome(
        Option.map(stored, (record) => {
          return record.status;
        }),
        'Ready',
      );
    });
  });

  it.effect('refuses to replace a tombstone with a live record and reports the tombstone', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      const tombstone = generation('Pending').delete(DELETED);
      yield* generations.save(tombstone);

      const outcome = yield* generations.save(generation('Ready'));

      assert.deepStrictEqual(
        outcome,
        SaveOutcomeSchema.cases.Deleted.make({
          tombstone,
        }),
      );
    });
  });

  it.effect('reads nothing for a request id that was never claimed', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const stored = yield* generations.get(generation('Pending').ref);

      assertNone(stored);
    });
  });

  it.effect('lists live records of every draft in key order and hides tombstones', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(pendingRequest('b', 'one'));
      yield* generations.save(pendingRequest('a', 'two'));
      yield* generations.save(pendingRequest('a', 'gone').delete(DELETED));

      const page = yield* generations.listAll();

      assert.deepStrictEqual(
        Array.map(page.items, (record) => {
          return `${record.draftId}/${record.requestId}`;
        }),
        ['a/two', 'b/one'],
      );
      assertNone(page.nextCursor);
    });
  });

  it.effect('continues a listing after its cursor, one page of fifty at a time', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* Effect.forEach(
        Array.range(100, 160),
        (index) => {
          return generations.save(pendingRequest('draft', `request-${index}`));
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const first = yield* generations.list('draft');
      const second = yield* generations.list('draft', Option.getOrUndefined(first.nextCursor));

      assert.lengthOf(first.items, 50);
      assertSome(first.nextCursor, 'draft/request-149');
      assert.deepStrictEqual(
        Array.map(second.items, (record): string => {
          return record.requestId;
        }),
        Array.map(Array.range(150, 160), (index) => {
          return `request-${index}`;
        }),
      );
      assertNone(second.nextCursor);
    });
  });

  it.effect('rejects a cursor it did not issue', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const failure = yield* Effect.flip(generations.listAll('not a cursor'));

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });

  it.effect('keeps every user to their own records', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;
      yield* new SqlGenerations(database.sql, 'bob').save(generation('Pending'));

      const page = yield* new SqlGenerations(database.sql, OWNER).listAll();

      assert.lengthOf(page.items, 0);
    });
  });
});
