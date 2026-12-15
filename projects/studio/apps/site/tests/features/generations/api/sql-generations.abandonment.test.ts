import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit';
import { DateTime, Effect, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, emptyGroup, generation, listedMember } from '#tests/helpers/generation-records.ts';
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
 * Moves the clock to the given number of seconds after the records under test were created.
 */
const secondsAfterCreation = (seconds: number) => {
  return CREATED.pipe(
    DateTime.add({
      seconds,
    }),
    DateTime.toEpochMillis,
    TestClock.setTime,
  );
};

/**
 * The status the test generation reads with.
 */
const readStatus = Effect.fnUntraced(function* (generations: SqlGenerations) {
  const stored = yield* generations.get(generation('Submitting').ref);

  return Option.map(stored, (record) => {
    return record.status;
  });
});

describe('SQL generation repository, abandoned submissions', () => {
  it.effect('reads a submission younger than a minute as still submitting', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(generation('Submitting'));
      yield* secondsAfterCreation(59);

      const status = yield* readStatus(generations);

      assert.deepStrictEqual(status, Option.some('Submitting'));
    });
  });

  it.effect('reads a submission a minute old as of unknown outcome, though nothing wrote it', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(generation('Submitting'));
      yield* secondsAfterCreation(60);

      const status = yield* readStatus(generations);

      assert.deepStrictEqual(status, Option.some('Unknown'));
    });
  });

  it.effect('lists a submission a minute old as of unknown outcome', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(generation('Submitting'));
      yield* secondsAfterCreation(60);

      const page = yield* generations.listAll({});

      const card = yield* firstOf(page.items);
      assert.strictEqual(card.status, 'Unknown');
    });
  });

  it.effect('lists a group whose member was submitting when it was projected as needing attention a minute later', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(emptyGroup().observe([listedMember('Ready'), listedMember('Submitting')]));
      yield* secondsAfterCreation(60);

      const page = yield* generations.listGroups({});

      const card = yield* firstOf(page.items);
      assert.strictEqual(card.status, 'Needs attention');
    });
  });

  it.effect('lists a group whose member is still submitting as generating', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(emptyGroup().observe([listedMember('Ready'), listedMember('Submitting')]));
      yield* secondsAfterCreation(59);

      const page = yield* generations.listGroups({});

      const card = yield* firstOf(page.items);
      assert.strictEqual(card.status, 'Generating');
    });
  });
});
