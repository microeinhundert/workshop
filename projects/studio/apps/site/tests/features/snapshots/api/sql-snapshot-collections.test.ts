import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option, Struct } from 'effect';

import { MAX_COLLECTION_MEMBERS, MAX_COLLECTIONS } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { SUMMER_ID, WINTER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { ADA, addedTimesOf, addition, BEN, creatorsOf, FIRST, idsOf, membership, MISSING, SECOND, stores, titlesOf, withTwoCollections } from '#tests/helpers/snapshot-collection-stores.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

describe('SQL snapshot collections', () => {
  describe('Collections', () => {
    it.effect('list newest first with the number of snapshots in each', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(SUMMER_ID, BEN), SECOND);

        const listed = yield* owner.list;

        assert.deepStrictEqual(
          Array.map(listed, (collection) => {
            return [collection.name, collection.size];
          }),
          [
            ['Winter lights', 0],
            ['Summer streets', 2],
          ],
        );
      });
    });

    it.effect('keep the name and the time of their first creation when they are made again under the same id', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.create(SUMMER_ID, 'Another name', SECOND);

        const listed = yield* owner.list;

        const summer = Array.findFirst(listed, (collection) => {
          return collection.id === SUMMER_ID;
        });

        assertSome(
          Option.map(summer, (collection) => {
            return [collection.name, DateTime.toEpochMillis(collection.createdAt)];
          }),
          ['Summer streets', DateTime.toEpochMillis(FIRST)],
        );
      });
    });

    it.effect('refuse the creation past the most a person may keep, and keep every one before it', () => {
      return Effect.gen(function* () {
        const { owner } = yield* stores;

        yield* Effect.forEach(
          Array.range(1, MAX_COLLECTIONS),
          (number) => {
            return owner.create(SnapshotCollectionIdSchema.make(`c${number}`), `Collection ${number}`, FIRST);
          },
          {
            concurrency: 1,
            discard: true,
          },
        );

        const past = yield* owner.create(MISSING, 'One too many', SECOND);
        const again = yield* owner.create(SnapshotCollectionIdSchema.make('c1'), 'Collection 1', SECOND);
        const listed = yield* owner.list;

        assertNone(past);
        assertSome(Option.map(again, Struct.get('name')), 'Collection 1');
        assert.lengthOf(listed, MAX_COLLECTIONS);
      });
    });

    it.effect('rename to the name given and answer the collection', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;

        const renamed = yield* owner.rename(SUMMER_ID, 'Long days');

        assertSome(Option.map(renamed, Struct.get('name')), 'Long days');
      });
    });
  });

  describe('Snapshots in a collection', () => {
    it.effect('list newest first with the finder’s record and the time they were added', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(SUMMER_ID, BEN), SECOND);

        const found = yield* owner.members(SUMMER_ID, MAX_COLLECTION_MEMBERS);

        assertSome(
          Option.map(found, ({ collection, members }) => {
            return [collection.size, idsOf(members), creatorsOf(members)];
          }),
          [2, [BEN.id, ADA.id], [BEN.creator, ADA.creator]],
        );
      });
    });

    it.effect('are read only up to the limit asked for, while the collection keeps counting all of them', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(SUMMER_ID, BEN), SECOND);

        const found = yield* owner.members(SUMMER_ID, 1);

        assertSome(
          Option.map(found, ({ collection, members }) => {
            return [collection.size, idsOf(members)];
          }),
          [2, [BEN.id]],
        );
      });
    });

    it.effect('are none for a collection that is none', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;

        const found = yield* owner.members(MISSING, MAX_COLLECTION_MEMBERS);

        assertNone(found);
      });
    });

    it.effect('join a collection once: adding one again changes nothing, not its first record or time', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(
          addition(SUMMER_ID, {
            ...ADA,
            title: 'Retitled',
          }),
          SECOND,
        );

        const found = yield* owner.members(SUMMER_ID, MAX_COLLECTION_MEMBERS);

        assertSome(
          Option.map(found, ({ collection, members }) => {
            return [collection.size, titlesOf(members), addedTimesOf(members)];
          }),
          [1, [ADA.title], [DateTime.toEpochMillis(FIRST)]],
        );
      });
    });

    it.effect('answer an addition as added, also when the collection holds the snapshot already', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;

        const first = yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        const again = yield* owner.add(addition(SUMMER_ID, ADA), SECOND);

        assert.deepStrictEqual([first, again], ['added', 'added']);
      });
    });

    it.effect('answer an addition to a collection that is none as missing, and keep nothing of it', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;

        const outcome = yield* owner.add(addition(MISSING, ADA), FIRST);
        const memberships = yield* owner.memberships(ADA.id);

        assert.deepStrictEqual([outcome, memberships], ['missing', []]);
      });
    });

    it.effect('keep at most MAX_COLLECTION_MEMBERS in a collection: another is refused as full, one it holds is not', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;

        yield* Effect.forEach(
          Array.range(1, MAX_COLLECTION_MEMBERS),
          (pageId) => {
            return owner.add(addition(SUMMER_ID, commonsSnapshotTakenOn(pageId, '2026-05-01')), FIRST);
          },
          {
            concurrency: 1,
          },
        );

        const refused = yield* owner.add(addition(SUMMER_ID, commonsSnapshotTakenOn(MAX_COLLECTION_MEMBERS + 1, '2026-05-01')), SECOND);
        const held = yield* owner.add(addition(SUMMER_ID, ADA), SECOND);
        const elsewhere = yield* owner.add(addition(WINTER_ID, ADA), SECOND);

        assert.deepStrictEqual([refused, held, elsewhere], ['full', 'added', 'added']);
      });
    });

    it.effect('may be in several collections at once', () => {
      return Effect.gen(function* () {
        const { owner } = yield* withTwoCollections;
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(WINTER_ID, ADA), SECOND);

        const memberships = yield* owner.memberships(ADA.id);

        assert.sameDeepMembers([...memberships], [membership(SUMMER_ID, ADA.id), membership(WINTER_ID, ADA.id)]);
      });
    });

    it.effect('leave the other collections and the favorite untouched when one is removed from a collection', () => {
      return Effect.gen(function* () {
        const { favorites, owner } = yield* withTwoCollections;
        yield* favorites.favorite(ADA, FIRST);
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(WINTER_ID, ADA), FIRST);

        yield* owner.remove(SUMMER_ID, ADA.id);

        const memberships = yield* owner.memberships(ADA.id);
        const saved = yield* favorites.listFavorites;

        assert.deepStrictEqual(memberships, [membership(WINTER_ID, ADA.id)]);
        assert.deepStrictEqual(idsOf(saved), [ADA.id]);
      });
    });
  });

  describe('Deleting a collection', () => {
    it.effect('deletes its snapshots with it in one batch and keeps the other collections and every favorite', () => {
      return Effect.gen(function* () {
        const { favorites, owner } = yield* withTwoCollections;
        yield* favorites.favorite(ADA, FIRST);
        yield* owner.add(addition(SUMMER_ID, ADA), FIRST);
        yield* owner.add(addition(SUMMER_ID, BEN), FIRST);
        yield* owner.add(addition(WINTER_ID, ADA), FIRST);

        yield* owner.delete(SUMMER_ID);

        const listed = yield* owner.list;
        const memberships = yield* owner.memberships(ADA.id);
        const gone = yield* owner.members(SUMMER_ID, MAX_COLLECTION_MEMBERS);
        const saved = yield* favorites.listFavorites;

        assert.deepStrictEqual(Array.map(listed, Struct.get('id')), [WINTER_ID]);
        assert.deepStrictEqual(memberships, [membership(WINTER_ID, ADA.id)]);
        assertNone(gone);
        assert.lengthOf(saved, 1);
      });
    });
  });
});
