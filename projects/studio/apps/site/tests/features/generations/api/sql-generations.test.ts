import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Duration, Effect, Function, Number, Option } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { ListedCard } from '#src/features/generations/model/listed-generations.ts';
import { SAVE_OUTCOME, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { DraftIdSchema, RequestIdSchema, UserIdSchema } from '#src/shared/model/identifiers.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, generation, promptedGeneration } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the generations in these tests are deleted.
 */
const DELETED = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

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

/**
 * The keys of the records saved by index, as `draft/request-<index>`, for the given indexes in order.
 */
const indexedKeys = (draftOf: (index: number) => string, indexes: readonly number[]) => {
  return Array.map(indexes, (index) => {
    return `${draftOf(index)}/request-${index}`;
  });
};

/**
 * Saves sixty-one pending records, `request-100` to `request-160`, each created as many minutes after `CREATED` as
 * its index and stored in the draft the index names.
 */
const saveIndexed = (generations: SqlGenerations, draftOf: (index: number) => string) => {
  return Effect.forEach(
    Array.range(100, 160),
    (index) => {
      return generations.save(pendingRequest(draftOf(index), `request-${index}`, index));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * The draft of an indexed record across two drafts: even indexes in `a`, odd ones in `b`.
 */
const alternatingDraft = (index: number) => {
  if (Number.remainder(index, 2) === 0) {
    return 'a';
  }

  return 'b';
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
        SAVE_OUTCOME.Deleted({
          tombstone,
        }),
      );
    });
  });

  it.effect('replaces a tombstone with another tombstone', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Pending').delete(DELETED));
      const replacement = generation('Ready').delete(DELETED);

      const outcome = yield* generations.save(replacement);

      assert.deepStrictEqual(outcome, WRITTEN);

      const stored = yield* generations.get(replacement.ref);

      assertSome(stored, replacement);
    });
  });

  it.effect('reads nothing for a request id that was never claimed', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const stored = yield* generations.get(generation('Pending').ref);

      assertNone(stored);
    });
  });

  it.effect('lists live records of every draft newest first, ties by key, and hides tombstones', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(pendingRequest('a', 'old'));
      yield* generations.save(pendingRequest('b', 'new', 60));
      yield* generations.save(pendingRequest('a', 'tie', 30));
      yield* generations.save(pendingRequest('b', 'tie', 30));
      yield* generations.save(pendingRequest('a', 'gone', 90).delete(DELETED));

      const page = yield* generations.listAll({});

      assert.deepStrictEqual(keysOf(page.items), ['b/new', 'b/tie', 'a/tie', 'a/old']);
      assertNone(page.nextCursor);
    });
  });

  it.effect('continues the listing of every draft after its cursor, newest first, one page of fifty at a time', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* saveIndexed(generations, alternatingDraft);

      const first = yield* generations.listAll({});

      const second = yield* generations.listAll({
        cursor: yield* Effect.fromOption(first.nextCursor),
      });

      assert.deepStrictEqual(keysOf(first.items), indexedKeys(alternatingDraft, Array.reverse(Array.range(111, 160))));
      assert.deepStrictEqual(keysOf(second.items), indexedKeys(alternatingDraft, Array.reverse(Array.range(100, 110))));
      assertNone(second.nextCursor);
    });
  });

  it.effect('lists one draft’s records newest first and continues after its cursor', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* saveIndexed(generations, Function.constant('draft'));
      yield* generations.save(pendingRequest('other', 'request', 200));

      const first = yield* generations.list(DraftIdSchema.make('draft'), {});

      const second = yield* generations.list(DraftIdSchema.make('draft'), {
        cursor: yield* Effect.fromOption(first.nextCursor),
      });

      assert.deepStrictEqual(keysOf(first.items), indexedKeys(Function.constant('draft'), Array.reverse(Array.range(111, 160))));
      assert.deepStrictEqual(keysOf(second.items), indexedKeys(Function.constant('draft'), Array.reverse(Array.range(100, 110))));
      assertNone(second.nextCursor);
    });
  });

  it.effect('lists only the images whose prompt holds the searched words, whatever their case', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(promptedGeneration('beach', 'A woman on the Beach at dusk', 10));
      yield* generations.save(promptedGeneration('city', 'A woman in a city street', 20));
      yield* generations.save(promptedGeneration('sea', 'The beachfront promenade', 30));
      yield* generations.save(pendingRequest('draft', 'unprompted', 40));

      const page = yield* generations.listImages({
        search: LibrarySearchSchema.make('beach'),
      });

      assert.deepStrictEqual(keysOf(page.items), ['draft/sea', 'draft/beach']);
    });
  });

  it.effect('matches the percent and underscore of a search as the characters they are', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(promptedGeneration('literal', '100%_sure', 10));
      yield* generations.save(promptedGeneration('other', '100 percent sure', 20));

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
          return generations.save(promptedGeneration(`request-${index}`, `Match ${index}`, index));
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      yield* generations.save(promptedGeneration('miss', 'Other', 200));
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

  it.effect('rejects a cursor it did not issue', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const failure = yield* Effect.flip(
        generations.listAll({
          cursor: ListingCursorSchema.make('not a cursor'),
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });

  it.effect('keeps every user to their own records', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;
      yield* new SqlGenerations(userRecords(database, UserIdSchema.make('bob'))).save(generation('Pending'));

      const page = yield* new SqlGenerations(userRecords(database, OWNER)).listAll({});

      assert.lengthOf(page.items, 0);
    });
  });
});
