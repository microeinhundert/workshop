import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option, Tuple } from 'effect';

import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { statusesBefore } from '#src/features/generations/model/generation-transitions.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { MISSING, SAVE_OUTCOME, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { CREATED, emptyGroup, generation } from '#tests/helpers/generation-records.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the generations in these tests are deleted.
 */
const DELETED = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * When a generation in these tests is deleted a second time.
 */
const LATER = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * The owner's generation repository on a fresh migrated database.
 */
const ownerGenerations = Effect.gen(function* () {
  const database = yield* migratedDatabase;

  return new SqlGenerations(userRecords(database, OWNER));
});

describe('SQL generation repository saves', () => {
  it.effect('replaces a live record on save', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      yield* generations.claim(generation('Pending'));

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

  it.effect('creates no record on save when none exists and reports it missing', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const outcome = yield* generations.save(generation('Ready'));

      assert.deepStrictEqual(outcome, MISSING);

      const stored = yield* generations.get(generation('Ready').ref);

      assertNone(stored);
    });
  });

  it.effect('refuses to replace a tombstone with a live record and reports the tombstone', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      const tombstone = generation('Pending').delete(DELETED);
      yield* generations.claim(tombstone);

      const outcome = yield* generations.save(generation('Ready'));

      assert.deepStrictEqual(
        outcome,
        SAVE_OUTCOME.Deleted({
          tombstone,
        }),
      );
    });
  });

  it.effect('keeps a finished record when a rejection is saved over it and reports the finished record', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      const finished = generation('Ready');
      yield* generations.claim(finished);

      const outcome = yield* generations.save(generation('Rejected'));

      assert.deepStrictEqual(
        outcome,
        SAVE_OUTCOME.Kept({
          stored: finished,
        }),
      );
    });
  });

  it.effect('keeps a tombstone when another tombstone is saved over it', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      const tombstone = generation('Pending').delete(DELETED);
      yield* generations.claim(tombstone);

      const outcome = yield* generations.save(generation('Ready').delete(LATER));

      assert.deepStrictEqual(
        outcome,
        SAVE_OUTCOME.Deleted({
          tombstone,
        }),
      );
    });
  });

  it.effect('keeps a group when a generation is saved under its request id', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;
      const group = emptyGroup();
      yield* generations.claim(group);

      const outcome = yield* generations.save(
        Generation.make({
          ...group.ref,
          created: CREATED,
          resolution: '2k',
          status: 'Pending',
        }),
      );

      assert.deepStrictEqual(
        outcome,
        SAVE_OUTCOME.Kept({
          stored: group,
        }),
      );
    });
  });

  it.effect('writes a save over exactly the stored statuses the transition table lets it follow', () => {
    return Effect.gen(function* () {
      const generations = yield* ownerGenerations;

      const written = yield* Effect.forEach(
        Array.cartesian(GenerationStatusSchema.literals, GenerationStatusSchema.literals),
        Effect.fnUntraced(function* ([stored, next], index) {
          const ref = {
            draftId: DraftIdSchema.make('draft'),
            requestId: RequestIdSchema.make(`request-${index}`),
          };

          yield* generations.claim(
            Generation.make({
              ...ref,
              created: CREATED,
              resolution: '2k',
              status: stored,
            }),
          );

          const outcome = yield* generations.save(
            Generation.make({
              ...ref,
              created: CREATED,
              resolution: '2k',
              status: next,
            }),
          );

          return Tuple.make(stored, next, SAVE_OUTCOME.$is('Written')(outcome));
        }),
        {
          concurrency: 1,
        },
      );

      const expected = Array.map(Array.cartesian(GenerationStatusSchema.literals, GenerationStatusSchema.literals), ([stored, next]) => {
        return Tuple.make(stored, next, Array.contains(statusesBefore(next), stored));
      });

      assert.deepStrictEqual(written, expected);
    });
  });
});
