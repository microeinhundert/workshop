import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option, Schema, Struct } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { SAVE_OUTCOME } from '#src/features/generations/model/save-outcome.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { generationRef, OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, generation } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';

/**
 * When the later records of these tests are created.
 */
const LATER = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * The owner's generation repository on a fresh migrated database.
 */
const ownerGenerations = Effect.gen(function* () {
  const database = yield* migratedDatabase;

  return new SqlGenerations(database, OWNER);
});

/**
 * An empty group of draft `draft` under the given request id.
 */
const groupNamed = (requestId: string) => {
  return GenerationGroup.make({
    created: LATER,
    draftId: IdentifierSchema.make('draft'),
    requestId: IdentifierSchema.make(requestId),
    resolution: '2k',
    status: 'Empty',
  });
};

/**
 * A ready repeat of `request` in group `group`, created at the given time.
 */
const repeatOf = (requestId: string, created: DateTime.Utc) => {
  return Generation.make({
    created,
    draftId: IdentifierSchema.make('draft'),
    groupId: IdentifierSchema.make('group'),
    origin: 'repeat',
    repeatOf: IdentifierSchema.make('request'),
    requestId: IdentifierSchema.make(requestId),
    resolution: '2k',
    status: 'Ready',
  });
};

/**
 * The request ids of a group's members, in the order the repository lists them.
 */
const memberIds = Effect.fn('memberIds')(function* (generations: SqlGenerations, group: string) {
  const members = yield* generations.members(generationRef('draft', group));

  return Array.map(members, Struct.get('requestId'));
});

/**
 * The group a stored generation reads with, if any.
 */
const storedGroupOf = Effect.fn('storedGroupOf')(function* (generations: SqlGenerations, requestId: string) {
  const stored = yield* generations.get(generationRef('draft', requestId));

  return stored.pipe(
    Option.filter(Schema.is(Generation)),
    Option.flatMapNullishOr((record) => {
      return record.groupId;
    }),
  );
});

describe('SQL generation groups', () => {
  it.effect('lists the members a group was claimed with, in the order they were created', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(repeatOf('second', LATER));
      yield* generations.claim(repeatOf('first', CREATED));

      const members = yield* memberIds(generations, 'group');

      assert.deepStrictEqual(members, ['first', 'second']);
    });
  });

  it.effect('keeps members created at the same time in the order they were written', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(repeatOf('b', LATER));
      yield* generations.claim(repeatOf('a', LATER));

      const members = yield* memberIds(generations, 'group');

      assert.deepStrictEqual(members, ['b', 'a']);
    });
  });

  it.effect('moves a generation that is alone into a new group and stores the group', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready'));

      const joined = yield* generations.startGroup(generation('Ready').ref, groupNamed('group'));

      const members = yield* memberIds(generations, 'group');
      const group = yield* generations.get(generationRef('draft', 'group'));
      assertSome(joined, IdentifierSchema.make('group'));
      assert.deepStrictEqual(members, ['request']);
      assert.isTrue(Option.isSome(group));
    });
  });

  it.effect('lists the moved generation only through its group', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready'));

      yield* generations.startGroup(generation('Ready').ref, groupNamed('group'));

      const page = yield* generations.listAll();
      assert.deepStrictEqual(Array.map(page.items, Struct.get('requestId')), ['group']);
    });
  });

  it.effect('keeps a membership when the generation as read before it moved is saved again', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Pending'));
      yield* generations.startGroup(generation('Pending').ref, groupNamed('group'));

      yield* generations.save(generation('Ready'));

      const groupId = yield* storedGroupOf(generations, 'request');
      const page = yield* generations.listAll();
      assertSome(groupId, IdentifierSchema.make('group'));
      assert.deepStrictEqual(Array.map(page.items, Struct.get('requestId')), ['group']);
    });
  });

  it.effect('moves a generation into one group only, storing no group that lost the move', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready'));
      yield* generations.startGroup(generation('Ready').ref, groupNamed('first'));

      const joined = yield* generations.startGroup(generation('Ready').ref, groupNamed('second'));

      const loser = yield* generations.get(generationRef('draft', 'second'));
      assertSome(joined, IdentifierSchema.make('first'));
      assertNone(loser);
    });
  });

  it.effect('starts no group for a deleted generation', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.save(generation('Ready').delete(LATER));

      const joined = yield* generations.startGroup(generation('Ready').ref, groupNamed('group'));

      const group = yield* generations.get(generationRef('draft', 'group'));
      assertNone(joined);
      assertNone(group);
    });
  });

  it.effect('refuses a live save over a member’s tombstone and reports the tombstone as that member', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      const tombstone = repeatOf('repeat', LATER).delete(LATER);
      yield* generations.claim(tombstone);

      const outcome = yield* generations.save(repeatOf('repeat', LATER));

      assert.deepStrictEqual(
        outcome,
        SAVE_OUTCOME.Deleted({
          tombstone,
        }),
      );
    });
  });

  it.effect('keeps a tombstoned member in its group', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(repeatOf('repeat', LATER));

      yield* generations.save(repeatOf('repeat', LATER).delete(LATER));

      const members = yield* generations.members(generationRef('draft', 'group'));
      assert.deepStrictEqual(
        Array.map(members, (member) => {
          return `${member.requestId}: ${member.status}`;
        }),
        ['repeat: Deleted'],
      );
    });
  });
});
