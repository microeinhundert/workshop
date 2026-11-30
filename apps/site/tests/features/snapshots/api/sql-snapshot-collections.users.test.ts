import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Array, Effect, Struct } from 'effect';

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

      const found = yield* other.members(SUMMER_ID);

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
});
