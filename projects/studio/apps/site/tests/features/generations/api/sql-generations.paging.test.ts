import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Array, Effect, Option } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import type { ListedCard } from '#src/features/generations/model/listed-generations.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { promptedGeneration } from '#tests/helpers/generation-records.ts';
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
 * The request ids of the cards of a page.
 */
const idsOf = (cards: readonly ListedCard[]) => {
  return Array.map(cards, (card) => {
    return card.requestId;
  });
};

/**
 * Saves `count` generations, `request-1` the oldest, each created as many minutes after the first as its number.
 */
const saveNumbered = (generations: SqlGenerations, count: number) => {
  return Effect.forEach(
    Array.range(1, count),
    (index) => {
      return generations.claim(promptedGeneration(`request-${index}`, `Match ${index}`, index));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

describe('SQL generation repository image paging', () => {
  it.effect('pages back to newer images with the cursor each page issues, as far as the newest page', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* saveNumbered(generations, 101);
      const first = yield* generations.listImages({});

      const second = yield* generations.listImages({
        cursor: yield* Effect.fromOption(first.nextCursor),
      });

      const third = yield* generations.listImages({
        cursor: yield* Effect.fromOption(second.nextCursor),
      });

      const secondAgain = yield* generations.listImages({
        cursor: yield* Effect.fromOption(third.previousCursor),
      });

      const firstAgain = yield* generations.listImages({
        cursor: yield* Effect.fromOption(secondAgain.previousCursor),
      });

      assert.deepStrictEqual(idsOf(secondAgain.items), idsOf(second.items));
      assert.deepStrictEqual(idsOf(firstAgain.items), idsOf(first.items));
      assert.deepStrictEqual([first.previousCursor, firstAgain.previousCursor], [Option.none(), Option.none()]);
    });
  });

  it.effect('pages on to older images again from a page reached by going back', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* saveNumbered(generations, 101);
      const first = yield* generations.listImages({});

      const second = yield* generations.listImages({
        cursor: yield* Effect.fromOption(first.nextCursor),
      });

      const third = yield* generations.listImages({
        cursor: yield* Effect.fromOption(second.nextCursor),
      });

      const secondAgain = yield* generations.listImages({
        cursor: yield* Effect.fromOption(third.previousCursor),
      });

      const thirdAgain = yield* generations.listImages({
        cursor: yield* Effect.fromOption(secondAgain.nextCursor),
      });

      assert.deepStrictEqual(idsOf(thirdAgain.items), idsOf(third.items));
      assertNone(thirdAgain.nextCursor);
    });
  });

  it.effect('offers no way back from the first page', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* saveNumbered(generations, 3);

      const page = yield* generations.listImages({});

      assertNone(page.previousCursor);
    });
  });
});
