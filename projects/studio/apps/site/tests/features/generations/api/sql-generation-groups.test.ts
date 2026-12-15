import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option, Predicate, Schema, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { SAVE_OUTCOME } from '#src/features/generations/model/save-outcome.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef, OWNER } from '#tests/helpers/addresses.ts';
import { failingLastWrite } from '#tests/helpers/failing-last-write.ts';
import { A_MINUTE_LATER, CREATED, generation, promptedGeneration, repeatJoining } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the later records of these tests are created.
 */
const LATER = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * The owner's group memberships and the generation repository that stores the records they group, on a fresh
 * migrated database, which they share.
 */
const ownerRepositories = Effect.map(migratedDatabase, (database) => {
  const records = userRecords(database, OWNER);

  return {
    database,
    generations: new SqlGenerations(records),
    groups: new SqlGenerationGroups(records),
  };
});

/**
 * An empty group of draft `draft` under the given request id.
 */
const groupNamed = (requestId: string) => {
  return GenerationGroup.make({
    created: LATER,
    draftId: DraftIdSchema.make('draft'),
    requestId: RequestIdSchema.make(requestId),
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
    draftId: DraftIdSchema.make('draft'),
    groupId: RequestIdSchema.make('group'),
    origin: 'repeat',
    repeatOf: RequestIdSchema.make('request'),
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: 'Ready',
  });
};

/**
 * Moves generation `request` into the group of the given request id, together with its repeat `repeat`.
 */
const startGroup = (groups: SqlGenerationGroups, requestId: string) => {
  const group = groupNamed(requestId);

  return groups.start(generation('Ready').ref, group, repeatJoining(group));
};

/**
 * The request ids of a group's members, in the order the repository lists them.
 */
const memberIds = Effect.fn('memberIds')(function* (groups: SqlGenerationGroups, group: string) {
  const members = yield* groups.members(generationRef('draft', group));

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
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(repeatOf('second', LATER));
      yield* generations.claim(repeatOf('first', CREATED));

      const members = yield* memberIds(groups, 'group');

      assert.deepStrictEqual(members, ['first', 'second']);
    });
  });

  it.effect('lists a member with what its group shows of it, and without the input and prompt it was submitted with', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;

      const member = replaceFields(Generation, promptedGeneration('prompted', 'A quiet street'), {
        error: Option.some('Provider failed'),
        groupId: RequestIdSchema.make('group'),
        message: 'Failed at the provider',
        origin: 'repeat',
        repeatOf: RequestIdSchema.make('request'),
        status: 'Failed',
      });

      yield* generations.claim(member);

      const members = yield* groups.members(generationRef('draft', 'group'));

      assert.deepStrictEqual(
        Array.map(members, (listed) => {
          return [listed.ref, listed.status, listed.created, listed.origin, listed.repeatOf, listed.error, listed.message, Predicate.hasProperty(listed, 'input'), Predicate.hasProperty(listed, 'submittedPrompt')];
        }),
        [[member.ref, 'Failed', member.created, 'repeat', member.repeatOf, Option.some('Provider failed'), 'Failed at the provider', false, false]],
      );
    });
  });

  it.effect('keeps members created at the same time in the order they were written', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(repeatOf('b', LATER));
      yield* generations.claim(repeatOf('a', LATER));

      const members = yield* memberIds(groups, 'group');

      assert.deepStrictEqual(members, ['b', 'a']);
    });
  });

  it.effect('moves a generation that is alone into a new group, storing the group and the member that joins it', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));

      const joined = yield* startGroup(groups, 'group');

      const members = yield* memberIds(groups, 'group');
      const group = yield* generations.get(generationRef('draft', 'group'));
      assertSome(joined, RequestIdSchema.make('group'));
      assert.deepStrictEqual(members, ['request', 'repeat']);
      assert.isTrue(Option.isSome(group));
    });
  });

  it.effect('leaves a generation alone, storing neither group nor member, when claiming the member fails', () => {
    return Effect.gen(function* () {
      const { database, generations } = yield* ownerRepositories;
      const failing = new SqlGenerationGroups(userRecords(failingLastWrite(database), OWNER));
      yield* generations.claim(generation('Ready'));

      yield* Effect.flip(startGroup(failing, 'group'));

      const groupId = yield* storedGroupOf(generations, 'request');
      const group = yield* generations.get(generationRef('draft', 'group'));
      const member = yield* generations.get(generationRef('draft', 'repeat'));
      assertNone(groupId);
      assertNone(group);
      assertNone(member);
    });
  });

  it.effect('leaves a generation alone while a record holds the key of the member that would join it', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));
      yield* generations.claim(repeatOf('repeat', LATER));

      const joined = yield* startGroup(groups, 'other');

      const group = yield* generations.get(generationRef('draft', 'other'));
      assertNone(joined);
      assertNone(group);
    });
  });

  it.effect('answers the group a generation belongs to, none for a generation alone', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(repeatOf('member', LATER));
      yield* generations.claim(generation('Ready'));

      const member = yield* groups.groupOf(generationRef('draft', 'member'));
      const alone = yield* groups.groupOf(generation('Ready').ref);

      assertSome(member, RequestIdSchema.make('group'));
      assertNone(alone);
    });
  });

  it.effect('lists the moved generation only through its group', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));

      yield* startGroup(groups, 'group');

      const page = yield* generations.listAll({});
      assert.deepStrictEqual(Array.map(page.items, Struct.get('requestId')), ['group']);
    });
  });

  it.effect('keeps a membership when the generation as read before it moved is saved again', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(generation('Pending'));
      yield* startGroup(groups, 'group');

      yield* generations.save(generation('Ready'));

      const groupId = yield* storedGroupOf(generations, 'request');
      const page = yield* generations.listAll({});
      assertSome(groupId, RequestIdSchema.make('group'));
      assert.deepStrictEqual(Array.map(page.items, Struct.get('requestId')), ['group']);
    });
  });

  it.effect('moves a generation into one group only, storing no group that lost the move', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready'));
      yield* startGroup(groups, 'first');

      const joined = yield* startGroup(groups, 'second');

      const loser = yield* generations.get(generationRef('draft', 'second'));
      assertSome(joined, RequestIdSchema.make('first'));
      assertNone(loser);
    });
  });

  it.effect('starts no group for a deleted generation', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(generation('Ready').delete(LATER));

      const joined = yield* startGroup(groups, 'group');

      const group = yield* generations.get(generationRef('draft', 'group'));
      const member = yield* generations.get(generationRef('draft', 'repeat'));
      assertNone(joined);
      assertNone(group);
      assertNone(member);
    });
  });

  it.effect('refuses a live save over a member’s tombstone and reports the tombstone as that member', () => {
    return Effect.gen(function* () {
      const { generations } = yield* ownerRepositories;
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

  it.effect('lists a member a minute into its submission as of unknown outcome', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(repeatJoining(groupNamed('group')));
      yield* A_MINUTE_LATER.pipe(DateTime.toEpochMillis, TestClock.setTime);

      const members = yield* groups.members(generationRef('draft', 'group'));

      assert.deepStrictEqual(Array.map(members, Struct.get('status')), ['Unknown']);
    });
  });

  it.effect('keeps a tombstoned member in its group', () => {
    return Effect.gen(function* () {
      const { generations, groups } = yield* ownerRepositories;
      yield* generations.claim(repeatOf('repeat', LATER));

      yield* generations.save(repeatOf('repeat', LATER).delete(LATER));

      const members = yield* groups.members(generationRef('draft', 'group'));
      assert.deepStrictEqual(
        Array.map(members, (member) => {
          return `${member.requestId}: ${member.status}`;
        }),
        ['repeat: Deleted'],
      );
    });
  });
});
