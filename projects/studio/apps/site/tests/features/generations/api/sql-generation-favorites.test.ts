import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Duration, Effect, Option, pipe, Schema, Tuple } from 'effect';

import { SqlGenerationFavorites } from '#src/features/generations/api/sql-generation-favorites.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupMembership } from '#src/features/generations/model/group-membership.ts';
import type { ListedCard } from '#src/features/generations/model/listed-generations.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import { DraftIdSchema, RequestIdSchema, type UserId, UserIdSchema } from '#src/shared/model/identifiers.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, emptyGroup, generation, promptedGeneration } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the generations in these tests are first marked favorites.
 */
const FAVORITED = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * When the generations in these tests are deleted.
 */
const DELETED = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * A user's favorites and the generation repository that stores the records they mark, on one database.
 */
const repositoriesOf = (database: RecordDatabase, userId: UserId) => {
  const records = userRecords(database, userId);

  return {
    favorites: new SqlGenerationFavorites(records),
    generations: new SqlGenerations(records),
  };
};

/**
 * The owner's favorites and generation repository on a fresh migrated database.
 */
const ownerRepositories = Effect.map(migratedDatabase, (database) => {
  return repositoriesOf(database, OWNER);
});

/**
 * A ready generation of one draft under the given request id, a member of a group when given its membership.
 */
const readyRequest = (draftId: string, requestId: string, membership?: GroupMembership) => {
  return Generation.make({
    ...membership,
    created: CREATED,
    draftId: DraftIdSchema.make(draftId),
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: 'Ready',
  });
};

/**
 * The favorite time a stored record reads with, if it is a favorite.
 */
const favoriteTimeOf = (stored: Option.Option<GenerationRecord>) => {
  return stored.pipe(
    Option.filter(Schema.is(Generation)),
    Option.flatMapNullishOr((record) => {
      return record.favoritedAt;
    }),
  );
};

/**
 * The keys of the cards of a page, as `draft/request`.
 */
const keysOf = (records: readonly ListedCard[]) => {
  return Array.map(records, (record) => {
    return `${record.draftId}/${record.requestId}`;
  });
};

describe('SQL generation favorites', () => {
  it.effect('marks a live generation a favorite, which it then reads with', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));

      const favorited = yield* favorites.favorite(generation('Ready').ref, FAVORITED);

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      assertSome(favorited, FAVORITED);
      assertSome(favoritedAt, FAVORITED);
    });
  });

  it.effect('keeps the first favorite time when a favorite is marked again', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));
      yield* favorites.favorite(generation('Ready').ref, FAVORITED);

      const again = yield* favorites.favorite(generation('Ready').ref, DELETED);

      assertSome(again, FAVORITED);
    });
  });

  it.effect('keeps a favorite when a later save replaces the record', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      yield* generations.claim(generation('Pending'));
      yield* favorites.favorite(generation('Pending').ref, FAVORITED);

      yield* generations.save(generation('Ready'));

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      assertSome(favoritedAt, FAVORITED);
    });
  });

  it.effect('unmarks a favorite', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));
      yield* favorites.favorite(generation('Ready').ref, FAVORITED);

      const unmarked = yield* favorites.unfavorite(generation('Ready').ref);

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      assert.isTrue(unmarked);
      assertNone(favoritedAt);
    });
  });

  it.effect('clears the favorite of a generation when its tombstone is saved', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));
      yield* favorites.favorite(generation('Ready').ref, FAVORITED);

      yield* generations.save(generation('Ready').delete(DELETED));

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      const page = yield* favorites.list({});
      assertNone(favoritedAt);
      assert.lengthOf(page.items, 0);
    });
  });

  it.effect('marks nothing for a deleted, unknown or group record', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      const group = emptyGroup();
      yield* generations.claim(readyRequest('draft', 'gone').delete(DELETED));
      yield* generations.claim(group);

      const outcomes = yield* Effect.forEach(
        [readyRequest('draft', 'gone').ref, readyRequest('draft', 'unknown').ref, group.ref],
        (ref) => {
          return Effect.all([favorites.favorite(ref, FAVORITED), favorites.unfavorite(ref)], {
            concurrency: 1,
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(outcomes, Array.replicate(Tuple.make(Option.none(), false), 3));
    });
  });

  it.effect('lists favorites newest favorite first, ties by key, including group members', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;

      const member = readyRequest('a', 'member', {
        groupId: RequestIdSchema.make('group'),
        origin: 'bulk',
      });

      yield* Effect.forEach([readyRequest('a', 'first'), readyRequest('b', 'tie'), readyRequest('a', 'tie'), member, readyRequest('c', 'plain')], generations.claim, {
        concurrency: 1,
        discard: true,
      });
      yield* favorites.favorite(readyRequest('a', 'first').ref, FAVORITED);
      yield* favorites.favorite(member.ref, DateTime.addDuration(FAVORITED, Duration.hours(1)));
      yield* favorites.favorite(readyRequest('a', 'tie').ref, DELETED);
      yield* favorites.favorite(readyRequest('b', 'tie').ref, DELETED);

      const page = yield* favorites.list({});

      assert.deepStrictEqual(keysOf(page.items), ['b/tie', 'a/tie', 'a/member', 'a/first']);
      assertNone(page.nextCursor);
    });
  });

  it.effect('lists only the favorites whose prompt holds the searched words', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      const beach = promptedGeneration('beach', 'A woman on the beach');
      const city = promptedGeneration('city', 'A woman in a city street');
      const unstarred = promptedGeneration('unstarred', 'Another beach');
      yield* Effect.forEach([beach, city, unstarred], generations.claim, {
        concurrency: 1,
        discard: true,
      });
      yield* favorites.favorite(beach.ref, FAVORITED);
      yield* favorites.favorite(city.ref, FAVORITED);

      const page = yield* favorites.list({
        search: LibrarySearchSchema.make('BEACH'),
      });

      assert.deepStrictEqual(keysOf(page.items), ['draft/beach']);
    });
  });

  it.effect('pages the favorites back to newer ones with the cursor of the page that follows them', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;

      yield* Effect.forEach(
        Array.range(100, 160),
        Effect.fnUntraced(function* (index) {
          const record = readyRequest('draft', `request-${index}`);
          yield* generations.claim(record);
          yield* favorites.favorite(record.ref, DateTime.addDuration(FAVORITED, Duration.minutes(index)));
        }),
        {
          concurrency: 1,
          discard: true,
        },
      );

      const first = yield* favorites.list({});

      const second = yield* favorites.list({
        cursor: yield* Effect.fromOption(first.nextCursor),
      });

      const back = yield* favorites.list({
        cursor: yield* Effect.fromOption(second.previousCursor),
      });

      assert.deepStrictEqual(keysOf(back.items), keysOf(first.items));
      assertNone(back.previousCursor);
    });
  });

  it.effect('continues the favorites listing after its cursor, one page of fifty at a time', () => {
    return Effect.gen(function* () {
      const { favorites, generations } = yield* ownerRepositories;
      yield* Effect.forEach(
        Array.range(100, 160),
        Effect.fnUntraced(function* (index) {
          const record = readyRequest('draft', `request-${index}`);
          yield* generations.claim(record);
          yield* favorites.favorite(record.ref, DateTime.addDuration(FAVORITED, Duration.minutes(index)));
        }),
        {
          concurrency: 1,
          discard: true,
        },
      );

      const first = yield* favorites.list({});

      const second = yield* favorites.list({
        cursor: yield* Effect.fromOption(first.nextCursor),
      });

      assert.lengthOf(first.items, 50);
      assert.isTrue(Option.isSome(first.nextCursor));
      assert.deepStrictEqual(
        keysOf(second.items),
        pipe(
          Array.range(100, 110),
          Array.reverse,
          Array.map((index) => {
            return `draft/request-${index}`;
          }),
        ),
      );
      assertNone(second.nextCursor);
    });
  });

  it.effect('rejects a favorites cursor it did not issue', () => {
    return Effect.gen(function* () {
      const { favorites } = yield* ownerRepositories;

      const failure = yield* Effect.flip(
        favorites.list({
          cursor: ListingCursorSchema.make('not a cursor'),
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });

  it.effect('keeps every user to their own favorites', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;
      const bob = repositoriesOf(database, UserIdSchema.make('bob'));
      yield* bob.generations.claim(generation('Ready'));
      yield* bob.favorites.favorite(generation('Ready').ref, FAVORITED);

      const owner = repositoriesOf(database, OWNER);
      const marked = yield* owner.favorites.favorite(generation('Ready').ref, FAVORITED);
      const page = yield* owner.favorites.list({});

      assertNone(marked);
      assert.lengthOf(page.items, 0);
    });
  });
});
