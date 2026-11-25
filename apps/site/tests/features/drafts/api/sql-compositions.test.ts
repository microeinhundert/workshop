import { assert, describe, it } from '@effect/vitest';
import { assertInstanceOf, assertSome } from '@effect/vitest/utils';
import { DateTime, Effect, Option, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findOne } from 'effect/sql/SqlSchema';

import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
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
  yield* compositions.save(draft());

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

  it.effect('records a submitted generation group on the stored draft', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;

      yield* compositions.markSubmitted(DRAFT, REQUEST, SUBMITTED);

      const stored = yield* compositions.get(DRAFT);

      assertSome(
        Option.map(stored, (composition) => {
          return composition.lastJob;
        }),
        REQUEST,
      );
    });
  });

  it.effect('claims the stored draft for the request submitted from it, also when that request claims it again', () => {
    return Effect.gen(function* () {
      const { compositions } = yield* storedDraft;

      yield* compositions.claimSubmission(DRAFT, CLAIM, SUBMITTED);
      yield* compositions.claimSubmission(DRAFT, CLAIM, SUBMITTED);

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
      yield* compositions.claimSubmission(DRAFT, CLAIM, SUBMITTED);

      const failure = yield* Effect.flip(compositions.claimSubmission(DRAFT, ANOTHER_CLAIM, SUBMITTED));

      const stored = yield* compositions.get(DRAFT);

      assertInstanceOf(failure, ValidationError);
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
      yield* compositions.claimSubmission(DRAFT, CLAIM, SUBMITTED);

      yield* compositions.claimSubmission(
        DRAFT,
        {
          ...ANOTHER_CLAIM,
          supersedes: Option.some(REQUEST),
        },
        SUBMITTED,
      );

      const stored = yield* compositions.get(DRAFT);

      assertSome(
        Option.map(stored, (composition) => {
          return composition.lastJob;
        }),
        ANOTHER_CLAIM.requestId,
      );
    });
  });

  it.effect('retries a lost compare-and-swap at most three times, then fails with a storage conflict', () => {
    return Effect.gen(function* () {
      const { compositions, sql } = yield* storedDraft;
      yield* losingEveryUpdate(sql);

      const failure = yield* Effect.flip(compositions.markSubmitted(DRAFT, REQUEST, SUBMITTED));

      assertInstanceOf(failure, StorageConflictError);
      const { attempts } = yield* updateAttempts(sql);

      assert.strictEqual(attempts, 4);
    });
  });

  it.effect('does not retry a write that fails for another reason', () => {
    return Effect.gen(function* () {
      const { compositions, sql } = yield* storedDraft;
      yield* failingEveryUpdate(sql);

      const failure = yield* Effect.flip(compositions.markSubmitted(DRAFT, REQUEST, SUBMITTED));

      assertInstanceOf(failure, OperationError);
      const { attempts } = yield* updateAttempts(sql);

      assert.strictEqual(attempts, 1);
    });
  });
});
