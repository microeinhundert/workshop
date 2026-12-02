import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Effect, Option, Struct } from 'effect';

import { MAX_COLLECTIONS, MAX_LISTED_COLLECTION_MEMBERS } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { SUMMER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { ADA, addition, FIRST, MISSING, SECOND, withTwoCollections } from '#tests/helpers/snapshot-collection-stores.ts';

describe('SQL snapshot collections of several users', () => {
  it.effect('keep each user’s own collection and name when two users make one under the same id', () => {
    return Effect.gen(function* () {
      const { other, owner } = yield* withTwoCollections;
      yield* other.create(SUMMER_ID, 'Bob', SECOND);

      const owners = yield* owner.list;
      const others = yield* other.list;

      assert.deepStrictEqual([Array.map(owners, Struct.get('name')), Array.map(others, Struct.get('name'))], [['Winter lights', 'Summer streets'], ['Bob']]);
    });
  });

  it.effect('are the owner’s alone', () => {
    return Effect.gen(function* () {
      const { other } = yield* withTwoCollections;

      const listed = yield* other.list;

      assert.deepStrictEqual(listed, []);
    });
  });

  it.effect('answer none when a collection that is none, or another user’s, is renamed', () => {
    return Effect.gen(function* () {
      const { other, owner } = yield* withTwoCollections;

      const missing = yield* owner.rename(MISSING, 'Nothing');
      const foreign = yield* other.rename(SUMMER_ID, 'Taken');
      const unchanged = yield* owner.list;

      assertNone(missing);
      assertNone(foreign);
      assert.deepStrictEqual(Array.map(unchanged, Struct.get('name')), ['Winter lights', 'Summer streets']);
    });
  });

  it.effect('are none for a collection of another user', () => {
    return Effect.gen(function* () {
      const { other } = yield* withTwoCollections;

      const found = yield* other.members(SUMMER_ID, MAX_LISTED_COLLECTION_MEMBERS);

      assertNone(found);
    });
  });

  it.effect('are not added to a collection that is none, or another user’s', () => {
    return Effect.gen(function* () {
      const { other, owner } = yield* withTwoCollections;
      yield* owner.add(addition(MISSING, ADA), FIRST);
      yield* other.add(addition(SUMMER_ID, ADA), FIRST);

      const memberships = yield* owner.memberships(ADA.id);
      const foreign = yield* other.memberships(ADA.id);

      assert.deepStrictEqual([memberships, foreign], [[], []]);
    });
  });

  it.effect('reaches no other user’s collection', () => {
    return Effect.gen(function* () {
      const { other, owner } = yield* withTwoCollections;
      yield* owner.add(addition(SUMMER_ID, ADA), FIRST);

      yield* other.delete(SUMMER_ID);

      const listed = yield* owner.list;
      const memberships = yield* owner.memberships(ADA.id);

      assert.lengthOf(listed, 2);
      assert.lengthOf(memberships, 1);
    });
  });

  it.effect('count only the owner’s collections against the most a person may keep', () => {
    return Effect.gen(function* () {
      const { other, owner } = yield* withTwoCollections;

      yield* Effect.forEach(
        Array.range(1, MAX_COLLECTIONS),
        (number) => {
          return other.create(SnapshotCollectionIdSchema.make(`c${number}`), `Collection ${number}`, FIRST);
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const made = yield* owner.create(MISSING, 'Mine too', SECOND);
      const listed = yield* owner.list;

      assertSome(Option.map(made, Struct.get('name')), 'Mine too');
      assert.lengthOf(listed, 3);
    });
  });
});
