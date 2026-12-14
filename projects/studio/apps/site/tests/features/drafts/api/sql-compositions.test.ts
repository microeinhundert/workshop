import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Duration, Effect, Function, Option, Predicate, Ref, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findOne } from 'effect/sql/SqlSchema';

import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { requireSubmissionClaim, type SubmissionClaim } from '#src/features/drafts/model/submission-claim.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import { DraftIdSchema, type RequestId, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OperationError, StorageConflictError, ValidationError } from '#src/shared/model/studio-failures.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { draft } from '#tests/helpers/complete-draft.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the draft in these tests is marked as submitted.
 */
const SUBMITTED = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * The id of the stored draft.
 */
const DRAFT = DraftIdSchema.make('draft');

/**
 * The request submitted from the stored draft.
 */
const REQUEST = RequestIdSchema.make('request');

/**
 * The claim of that request on a draft, superseding none.
 */
const CLAIM = {
  requestId: REQUEST,
  supersedes: Option.none(),
};

/**
 * The claim of another request on a draft, superseding none.
 */
const ANOTHER_CLAIM = {
  requestId: RequestIdSchema.make('another-request'),
  supersedes: Option.none(),
};

/**
 * Writes a claim on the stored draft, as a submission does.
 */
const claiming = (compositions: SqlCompositions, claim: SubmissionClaim) => {
  return compositions.change(DRAFT, (stored) => {
    return Effect.fromResult(requireSubmissionClaim(stored, claim, SUBMITTED));
  });
};

/**
 * The count of update attempts the attempt log recorded.
 */
const AttemptCountSchema = Schema.Struct({
  attempts: Schema.Int,
});

/**
 * The owner's draft repository on a fresh migrated database holding the complete draft, with its SQL client.
 */
const storedDraft = Effect.gen(function* () {
  const database = yield* migratedDatabase;
  const compositions = new SqlCompositions(userRecords(database, OWNER));
  yield* compositions.add(draft());

  return {
    compositions,
    sql: database.sql,
  };
});

/**
 * Creates the log the update triggers below record every attempt to update a draft row in.
 */
const logUpdateAttempts = (sql: SqlClient) => {
  return sql`CREATE TABLE update_attempts (id INTEGER PRIMARY KEY)`;
};

/**
 * Makes every update of a draft row lose its compare-and-swap, as when another request changed the draft meanwhile:
 * the trigger logs the attempt and leaves the row unchanged (`RAISE(IGNORE)` keeps what the trigger wrote before).
 */
const losingEveryUpdate = Effect.fnUntraced(function* (sql: SqlClient) {
  yield* logUpdateAttempts(sql);
  yield* sql`CREATE TRIGGER lose_draft_updates BEFORE UPDATE ON drafts BEGIN INSERT INTO update_attempts (id) VALUES (NULL); SELECT RAISE(IGNORE); END`;
});

/**
 * Makes every update of a draft row fail as an unavailable database would: the trigger logs the attempt and fails the
 * statement (`RAISE(FAIL)` keeps what the trigger wrote before).
 */
const failingEveryUpdate = Effect.fnUntraced(function* (sql: SqlClient) {
  yield* logUpdateAttempts(sql);
  yield* sql`CREATE TRIGGER fail_draft_updates BEFORE UPDATE ON drafts BEGIN INSERT INTO update_attempts (id) VALUES (NULL); SELECT RAISE(FAIL, 'Storage unavailable'); END`;
});

/**
 * How often a draft row update was attempted.
 */
const updateAttempts = (sql: SqlClient) => {
  return findOne({
    execute: () => {
      return sql`SELECT COUNT(*) AS attempts FROM update_attempts`;
    },
    Request: Schema.Void,
    Result: AttemptCountSchema,
  })();
};

describe('SQL composition repository', () => {
  it.effect('answers whether the user has a draft under an id', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;

      const stored = yield* compositions.has(DRAFT);
      const unknown = yield* compositions.has(DraftIdSchema.make('unknown'));

      assert.isTrue(stored);
      assert.isFalse(unknown);
    });
  });

  it.effect('lists the thirty drafts changed last, the latest first', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;
      const compositions = new SqlCompositions(userRecords(database, OWNER));

      yield* Effect.forEach(
        Array.range(1, 31),
        (minute) => {
          return compositions.add(
            replaceFields(Composition, draft(), {
              id: DraftIdSchema.make(`draft-${(minute * 7) % 31}`),
              updated: DateTime.add(SUBMITTED, {
                minutes: minute,
              }),
            }),
          );
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const listed = yield* compositions.list;

      assert.deepStrictEqual(
        Array.map(listed, (listedDraft) => {
          return DateTime.distance(SUBMITTED, listedDraft.updated).pipe(Duration.toMinutes);
        }),
        Array.reverse(Array.range(2, 31)),
      );
    });
  });

  it.effect('claims the stored draft for the request submitted from it, also when that request claims it again', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;

      yield* claiming(compositions, CLAIM);
      yield* claiming(compositions, CLAIM);

      const stored = yield* compositions.get(DRAFT);

      assertSome(
        Option.map(stored, (composition) => {
          return composition.lastJob;
        }),
        REQUEST,
      );
    });
  });

  it.effect('refuses to claim a draft that another request already claimed and keeps that request', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;
      yield* claiming(compositions, CLAIM);

      const failure = yield* Effect.flip(claiming(compositions, ANOTHER_CLAIM));

      const stored = yield* compositions.get(DRAFT);

      assert.instanceOf(failure, ValidationError);
      assertSome(
        Option.map(stored, (composition) => {
          return composition.lastJob;
        }),
        REQUEST,
      );
    });
  });

  it.effect('lets a claim replace the request it supersedes on the stored draft', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;
      yield* claiming(compositions, CLAIM);

      yield* claiming(compositions, {
        ...ANOTHER_CLAIM,
        supersedes: Option.some(REQUEST),
      });

      const stored = yield* compositions.get(DRAFT);

      assertSome(
        Option.map(stored, (composition) => {
          return composition.lastJob;
        }),
        ANOTHER_CLAIM.requestId,
      );
    });
  });

  it.effect('deletes the draft once its check passed', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;

      const deleted = yield* compositions.discard(DRAFT, Function.constant(Effect.void));

      const stored = yield* compositions.get(DRAFT);

      assert.strictEqual(deleted.id, DRAFT);
      assert.isTrue(Option.isNone(stored));
    });
  });

  it.effect('keeps the draft when its check fails', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;

      const failure = yield* Effect.flip(
        compositions.discard(DRAFT, () => {
          return Effect.fail(
            ValidationError.make({
              message: 'In use',
            }),
          );
        }),
      );

      const stored = yield* compositions.get(DRAFT);

      assert.instanceOf(failure, ValidationError);
      assert.isTrue(Option.isSome(stored));
    });
  });

  it.effect('checks the newer draft again when another request wrote between its check and its deletion', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;
      const checks = yield* Ref.make(Array.empty<Option.Option<RequestId>>());

      /**
       * Records the claim each check saw, and claims the draft in the first one, as another request does between the
       * check and the deletion.
       */
      const check = Effect.fnUntraced(function* (stored: Composition) {
        const all = yield* Ref.updateAndGet(checks, Array.append(Option.fromUndefinedOr(stored.lastJob)));

        if (Predicate.isTupleOf(all, 1)) {
          yield* claiming(compositions, CLAIM);
        }
      });

      const deleted = yield* compositions.discard(DRAFT, check);

      const seen = yield* Ref.get(checks);

      assert.deepStrictEqual(seen, [Option.none(), Option.some(REQUEST)]);
      assert.strictEqual(deleted.lastJob, REQUEST);
    });
  });

  it.effect('retries a lost compare-and-swap at most three times, then fails with a storage conflict', () => {
    return Effect.gen(function* () {
      const { compositions, sql } = yield* storedDraft;
      yield* losingEveryUpdate(sql);

      const failure = yield* Effect.flip(claiming(compositions, CLAIM));

      assert.instanceOf(failure, StorageConflictError);
      const { attempts } = yield* updateAttempts(sql);

      assert.strictEqual(attempts, 4);
    });
  });

  it.effect('does not retry a write that fails for another reason', () => {
    return Effect.gen(function* () {
      const { compositions, sql } = yield* storedDraft;
      yield* failingEveryUpdate(sql);

      const failure = yield* Effect.flip(claiming(compositions, CLAIM));

      assert.instanceOf(failure, OperationError);
      const { attempts } = yield* updateAttempts(sql);

      assert.strictEqual(attempts, 1);
    });
  });
});
