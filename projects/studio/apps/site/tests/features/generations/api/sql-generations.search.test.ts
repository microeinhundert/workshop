import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Array, DateTime, Duration, Effect } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { ListedCard } from '#src/features/generations/model/listed-generations.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, promptedGeneration } from '#tests/helpers/generation-records.ts';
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
 * A pending generation of one draft under the given request id, created the given minutes after `CREATED`.
 */
const pendingRequest = (draftId: string, requestId: string, minutes = 0) => {
  return Generation.make({
    created: DateTime.addDuration(CREATED, Duration.minutes(minutes)),
    draftId: DraftIdSchema.make(draftId),
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: 'Pending',
  });
};

/**
 * The keys of the cards of a page, as `draft/request`.
 */
const keysOf = (cards: readonly ListedCard[]) => {
  return Array.map(cards, (card) => {
    return `${card.draftId}/${card.requestId}`;
  });
};

describe('SQL generation repository image search', () => {
  it.effect('lists only the images whose prompt holds the searched words, whatever their case', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(promptedGeneration('beach', 'A woman on the Beach at dusk', 10));
      yield* generations.claim(promptedGeneration('city', 'A woman in a city street', 20));
      yield* generations.claim(promptedGeneration('sea', 'The beachfront promenade', 30));
      yield* generations.claim(pendingRequest('draft', 'unprompted', 40));

      const page = yield* generations.listImages({
        search: LibrarySearchSchema.make('beach'),
      });

      assert.deepStrictEqual(keysOf(page.items), ['draft/sea', 'draft/beach']);
    });
  });

  it.effect('matches the percent and underscore of a search as the characters they are', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(promptedGeneration('literal', '100%_sure', 10));
      yield* generations.claim(promptedGeneration('other', '100 percent sure', 20));

      const page = yield* generations.listImages({
        search: LibrarySearchSchema.make('0%_s'),
      });

      assert.deepStrictEqual(keysOf(page.items), ['draft/literal']);
    });
  });

  it.effect('pages through the images a search matches, fifty at a time', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      yield* Effect.forEach(
        Array.range(100, 160),
        (index) => {
          return generations.claim(promptedGeneration(`request-${index}`, `Match ${index}`, index));
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      yield* generations.claim(promptedGeneration('miss', 'Other', 200));
      const search = LibrarySearchSchema.make('match');

      const first = yield* generations.listImages({
        search,
      });

      const second = yield* generations.listImages({
        cursor: yield* Effect.fromOption(first.nextCursor),
        search,
      });

      assert.deepStrictEqual([first.items.length, second.items.length], [50, 11]);
      assertNone(second.nextCursor);
    });
  });
});
