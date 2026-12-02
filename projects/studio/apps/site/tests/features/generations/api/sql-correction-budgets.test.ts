import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Predicate } from 'effect';

import { MAX_VERIFICATION_RETRIES } from '#src/features/drafts/model/generation-mode.ts';
import { SqlCorrectionBudgets } from '#src/features/generations/api/sql-correction-budgets.ts';
import { UserIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef, OWNER } from '#tests/helpers/addresses.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The requested output whose budget the attempts in these tests spend.
 */
const ROOT = generationRef('draft', 'request');

/**
 * A correction attempt of the root under its own draft and request.
 */
const attempt = (draftId: string) => {
  return {
    ref: generationRef(draftId, 'correction'),
    root: ROOT,
  };
};

/**
 * The attempts of distinct correction drafts, one more than the budget allows.
 */
const OVER_BUDGET = Array.map(Array.range(0, MAX_VERIFICATION_RETRIES), (index) => {
  return attempt(`correction-${index}`);
});

/**
 * The owner's verification budgets on a fresh migrated database.
 */
const ownerBudgets = Effect.map(migratedDatabase, (database) => {
  return new SqlCorrectionBudgets(userRecords(database, OWNER));
});

describe('Correction budgets in SQL', () => {
  it.effect('reserves a slot for each attempt up to the budget and none after it', () => {
    return Effect.gen(function* () {
      const budgets = yield* ownerBudgets;

      const reserved = yield* Effect.forEach(OVER_BUDGET, budgets.reserve, {
        concurrency: 1,
      });

      assert.deepStrictEqual(reserved, [...Array.replicate(true, MAX_VERIFICATION_RETRIES), false]);
    });
  });

  it.effect('frees the slot of a released attempt for another attempt', () => {
    return Effect.gen(function* () {
      const budgets = yield* ownerBudgets;
      const spent = Array.take(OVER_BUDGET, MAX_VERIFICATION_RETRIES);
      yield* Effect.forEach(spent, budgets.reserve, {
        concurrency: 1,
      });

      yield* budgets.release(attempt('correction-0').ref);

      const reserved = yield* budgets.reserve(attempt('after-release'));

      assert.isTrue(reserved);
    });
  });

  it.effect('never exceeds the budget under concurrent reservations', () => {
    return Effect.gen(function* () {
      const budgets = yield* ownerBudgets;

      const reserved = yield* Effect.forEach(OVER_BUDGET, budgets.reserve, {
        concurrency: 'unbounded',
      });

      assert.lengthOf(Array.filter(reserved, Predicate.isTruthy), MAX_VERIFICATION_RETRIES);
    });
  });

  it.effect('keeps the slot an attempt already holds after the budget is spent', () => {
    return Effect.gen(function* () {
      const budgets = yield* ownerBudgets;
      yield* Effect.forEach(OVER_BUDGET, budgets.reserve, {
        concurrency: 1,
      });

      const isReserved = yield* budgets.reserve(attempt('correction-0'));

      assert.isTrue(isReserved);
    });
  });

  it.effect('keeps each user’s budget apart', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;
      const owner = new SqlCorrectionBudgets(userRecords(database, OWNER));
      const other = new SqlCorrectionBudgets(userRecords(database, UserIdSchema.make('bob')));
      yield* Effect.forEach(OVER_BUDGET, owner.reserve, {
        concurrency: 1,
      });

      const isReserved = yield* other.reserve(attempt('correction-0'));

      assert.isTrue(isReserved);
    });
  });
});
