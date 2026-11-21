import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Duration, Effect, Option, Schema } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupMembership } from '#src/features/generations/model/group-membership.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, emptyGroup, generation } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';

/**
 * When the generations in these tests are first marked favorites.
 */
const FAVORITED = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * When the generations in these tests are deleted.
 */
const DELETED = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * The owner's generation repository on a fresh migrated database.
 */
const ownerGenerations = Effect.gen(function* () {
  const database = yield* migratedDatabase;

  return new SqlGenerations(database, OWNER);
});

/**
 * A ready generation of one draft under the given request id, a member of a group when given its membership.
 */
const readyRequest = (draftId: string, requestId: string, membership?: GroupMembership) => {
  return Generation.make({
    ...membership,
    created: CREATED,
    draftId: IdentifierSchema.make(draftId),
    requestId: IdentifierSchema.make(requestId),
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
 * The keys of the records of a page, as `draft/request`.
 */
const keysOf = (records: readonly GenerationRecord[]) => {
  return Array.map(records, (record) => {
    return `${record.draftId}/${record.requestId}`;
  });
};

describe('SQL generation repository favorites', () => {
  it.effect('marks a live generation a favorite, which it then reads with', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready'));

      const favorited = yield* generations.favorite(generation('Ready').ref, FAVORITED);

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      assertSome(favorited, FAVORITED);
      assertSome(favoritedAt, FAVORITED);
    });
  });

  it.effect('keeps the first favorite time when a favorite is marked again', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready'));
      yield* generations.favorite(generation('Ready').ref, FAVORITED);

      const again = yield* generations.favorite(generation('Ready').ref, DELETED);

      assertSome(again, FAVORITED);
    });
  });

  it.effect('keeps a favorite when a later save replaces the record', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Pending'));
      yield* generations.favorite(generation('Pending').ref, FAVORITED);

      yield* generations.save(generation('Ready'));

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      assertSome(favoritedAt, FAVORITED);
    });
  });

  it.effect('unmarks a favorite', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready'));
      yield* generations.favorite(generation('Ready').ref, FAVORITED);

      const unmarked = yield* generations.unfavorite(generation('Ready').ref);

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      assert.isTrue(unmarked);
      assertNone(favoritedAt);
    });
  });

  it.effect('clears the favorite of a generation when its tombstone is saved', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready'));
      yield* generations.favorite(generation('Ready').ref, FAVORITED);

      yield* generations.save(generation('Ready').delete(DELETED));

      const favoritedAt = yield* generations.get(generation('Ready').ref).pipe(Effect.map(favoriteTimeOf));
      const favorites = yield* generations.listFavorites();
      assertNone(favoritedAt);
      assert.lengthOf(favorites.items, 0);
    });
  });

  it.effect('marks nothing for a deleted, unknown or group record', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      const group = emptyGroup();
      yield* generations.save(readyRequest('draft', 'gone').delete(DELETED));
      yield* generations.save(group);

      const outcomes = yield* Effect.forEach(
        [readyRequest('draft', 'gone').ref, readyRequest('draft', 'unknown').ref, group.ref],
        (ref) => {
          return Effect.all([generations.favorite(ref, FAVORITED), generations.unfavorite(ref)], {
            concurrency: 1,
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(outcomes, Array.replicate([Option.none(), false] as const, 3));
    });
  });

  it.effect('lists favorites newest favorite first, ties by key, including group members', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const member = readyRequest('a', 'member', {
        groupId: IdentifierSchema.make('group'),
        origin: 'bulk',
      });

      yield* Effect.forEach([readyRequest('a', 'first'), readyRequest('b', 'tie'), readyRequest('a', 'tie'), member, readyRequest('c', 'plain')], generations.save, {
        concurrency: 1,
        discard: true,
      });
      yield* generations.favorite(readyRequest('a', 'first').ref, FAVORITED);
      yield* generations.favorite(member.ref, DateTime.addDuration(FAVORITED, Duration.hours(1)));
      yield* generations.favorite(readyRequest('a', 'tie').ref, DELETED);
      yield* generations.favorite(readyRequest('b', 'tie').ref, DELETED);

      const page = yield* generations.listFavorites();

      assert.deepStrictEqual(keysOf(page.items), ['b/tie', 'a/tie', 'a/member', 'a/first']);
      assertNone(page.nextCursor);
    });
  });

  it.effect('continues the favorites listing after its cursor, one page of fifty at a time', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* Effect.forEach(
        Array.range(100, 160),
        Effect.fnUntraced(function* (index) {
          const record = readyRequest('draft', `request-${index}`);
          yield* generations.save(record);
          yield* generations.favorite(record.ref, DateTime.addDuration(FAVORITED, Duration.minutes(index)));
        }),
        {
          concurrency: 1,
          discard: true,
        },
      );

      const first = yield* generations.listFavorites();
      const second = yield* generations.listFavorites(Option.getOrUndefined(first.nextCursor));

      assert.lengthOf(first.items, 50);
      assertSome(first.nextCursor, '2026-01-02T01:51:00.000Z/draft/request-111');
      assert.deepStrictEqual(
        keysOf(second.items),
        Array.map(Array.reverse(Array.range(100, 110)), (index) => {
          return `draft/request-${index}`;
        }),
      );
      assertNone(second.nextCursor);
    });
  });

  it.effect('rejects a favorites cursor it did not issue', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const failure = yield* Effect.flip(generations.listFavorites('not a cursor'));

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });

  it.effect('keeps every user to their own favorites', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;
      const bob = new SqlGenerations(database, 'bob');
      yield* bob.save(generation('Ready'));
      yield* bob.favorite(generation('Ready').ref, FAVORITED);

      const owner = new SqlGenerations(database, OWNER);
      const marked = yield* owner.favorite(generation('Ready').ref, FAVORITED);
      const page = yield* owner.listFavorites();

      assertNone(marked);
      assert.lengthOf(page.items, 0);
    });
  });
});
