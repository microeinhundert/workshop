import { assert, describe, it } from '@effect/vitest';
import { Array, DateTime, Effect, Function, MutableHashMap, Schema, String } from 'effect';

import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { SqlSnapshotCollections } from '#src/features/snapshots/api/sql-snapshot-collections.ts';
import { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { ERASED_RECORD_TABLES, ERASED_TABLES, SqlUserErasure } from '#src/shared/api/sql-user-erasure.ts';
import { eraseUserData } from '#src/shared/lib/erase-user-data.ts';
import { SnapshotCollectionIdSchema, UserIdSchema } from '#src/shared/model/identifiers.ts';
import { Erasure } from '#src/shared/model/user-erasure.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { draft } from '#tests/helpers/complete-draft.ts';
import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * Another user, whose data an erasure of the owner leaves alone.
 */
const OTHER = UserIdSchema.make('bob');

/**
 * Any stored bytes.
 */
const BYTES = {
  data: new Uint8Array(1),
  mime: 'image/png',
};

/**
 * How many rows the owner has in each table the erasure deletes from, in the order of `ERASED_RECORD_TABLES`.
 */
const rowCounts = Effect.fn('rowCounts')(function* (sql: Effect.Success<typeof migratedDatabase>['sql']) {
  return yield* Effect.forEach(
    ERASED_RECORD_TABLES,
    (table) => {
      return Effect.map(sql`SELECT 1 FROM ${sql(table)} WHERE user_id = ${OWNER}`, (rows) => {
        return rows.length;
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The time since which work counts as recent.
 */
const SINCE = DateTime.makeUnsafe('2026-01-01T00:00:00.000Z');

/**
 * A table's name, as the schema reports it.
 */
const TableNameSchema = Schema.Struct({
  name: Schema.String,
});

/**
 * Both users with a draft, a snapshot collection and a stored file each, on one fresh database and bucket.
 */
const twoUsers = Effect.gen(function* () {
  const database = yield* migratedDatabase;
  const bucket = new MemoryBucket();
  const now = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

  yield* Effect.forEach(
    [OWNER, OTHER],
    (userId) => {
      return Effect.gen(function* () {
        const records = userRecords(database, userId);
        yield* new SqlCompositions(records).add(draft());
        yield* new SqlSnapshotCollections(records).create(SnapshotCollectionIdSchema.make('trips'), 'Trips', now);
        yield* new UserStorage(bucket, userId).putBlob('images/one', BYTES);
      });
    },
    {
      concurrency: 1,
    },
  );

  return {
    bucket,
    database,
    erasure: new SqlUserErasure(userRecords(database, OWNER), new UserStorage(bucket, OWNER)),
  };
});

/**
 * The names of the tables that hold rows of a user, which the schema marks with a `user_id` column.
 */
const userTables = Effect.fn('userTables')(function* (sql: Effect.Success<typeof migratedDatabase>['sql']) {
  const tables = yield* sql`SELECT name FROM sqlite_master WHERE type = 'table' AND EXISTS (SELECT 1 FROM pragma_table_info(sqlite_master.name) WHERE name = 'user_id')`;
  const decoded = yield* Schema.decodeUnknownEffect(Schema.Array(TableNameSchema))(tables);

  return Array.sort(
    Array.map(decoded, ({ name }) => {
      return name;
    }),
    String.Order,
  );
});

it.effect('erases every table of the schema that holds a user’s rows', () => {
  return Effect.gen(function* () {
    const { database } = yield* twoUsers;

    const tables = yield* userTables(database.sql);

    assert.deepStrictEqual(tables, Array.sort(['drafts', ...ERASED_TABLES], String.Order));
  });
});

it.effect('erases the owner’s records and files and leaves another user’s', () => {
  return Effect.gen(function* () {
    const { bucket, database, erasure } = yield* twoUsers;

    yield* erasure.eraseRecords(SINCE);
    yield* erasure.eraseFiles;

    const drafts = yield* database.sql`SELECT user_id FROM drafts`;
    const collections = yield* database.sql`SELECT user_id FROM snapshot_collections`;
    assert.deepStrictEqual(drafts, [
      {
        userId: OTHER,
      },
    ]);
    assert.deepStrictEqual(collections, [
      {
        userId: OTHER,
      },
    ]);
    assert.deepStrictEqual(bucket.objects.pipe(MutableHashMap.keys, Array.fromIterable), [`users/${OTHER}/images/one`]);
  });
});

it.effect('deletes nothing while a generation that was not deleted started since the given time, and reports it was blocked', () => {
  return Effect.gen(function* () {
    const { database, erasure } = yield* twoUsers;

    yield* database.sql`INSERT INTO generations (user_id, draft_id, request_id, kind, status, is_listed, created, body) VALUES (${OWNER}, 'draft-1', 'request-1', 'generation', 'Pending', 1, '2026-01-01T12:00:00.000Z', '{}')`;

    const before = yield* rowCounts(database.sql);
    const blocked = yield* erasure.eraseRecords(SINCE);
    const after = yield* rowCounts(database.sql);

    assert.isTrue(blocked);
    assert.deepStrictEqual(after, before);
    assert.isTrue(
      Array.some(after, (count) => {
        return count > 0;
      }),
    );
  });
});

it.effect('deletes nothing while a draft is claimed by a request without a record since the given time', () => {
  return Effect.gen(function* () {
    const { database, erasure } = yield* twoUsers;

    yield* database.sql`UPDATE drafts SET body = json_set(body, '$.lastJob', 'group-request', '$.claimedAt', '2026-01-01T12:00:00.000Z') WHERE user_id = ${OWNER}`;

    const before = yield* rowCounts(database.sql);
    const blocked = yield* erasure.eraseRecords(SINCE);
    const after = yield* rowCounts(database.sql);

    assert.isTrue(blocked);
    assert.deepStrictEqual(after, before);
    assert.isTrue(
      Array.some(after, (count) => {
        return count > 0;
      }),
    );
  });
});

it.effect('deletes the records of a user whose claim without a record is older than the given time', () => {
  return Effect.gen(function* () {
    const { database, erasure } = yield* twoUsers;

    yield* database.sql`UPDATE drafts SET body = json_set(body, '$.lastJob', 'abandoned-request', '$.claimedAt', '2025-12-31T12:00:00.000Z') WHERE user_id = ${OWNER}`;

    const blocked = yield* erasure.eraseRecords(SINCE);
    const after = yield* rowCounts(database.sql);

    assert.isFalse(blocked);
    assert.deepStrictEqual(after, Array.map(ERASED_RECORD_TABLES, Function.constant(0)));
  });
});

it.effect('deletes the records of a user with no recent work, and reports it was not blocked', () => {
  return Effect.gen(function* () {
    const { erasure } = yield* twoUsers;

    const blocked = yield* erasure.eraseRecords(SINCE);

    assert.isFalse(blocked);
  });
});

it.effect('deletes the drafts first, so a request after the batch finds no draft to claim', () => {
  return Effect.sync(() => {
    assert.strictEqual(ERASED_RECORD_TABLES[0], 'drafts');
  });
});

/**
 * The erasure of the owner on a database whose batch answers the first statement with the given rows, as a database
 * that answers something else than the guard's single bit would.
 */
const erasureAnswering = Effect.fn('erasureAnswering')(function* (answer: readonly unknown[]) {
  const { bucket, database } = yield* twoUsers;
  const records = userRecords(database, OWNER);

  const answering = {
    ...records,
    database: {
      ...records.database,
      atomically: (statements: Parameters<typeof database.atomically>[0]) => {
        return Effect.map(database.atomically(statements), (results) => {
          return [answer, ...Array.drop(results, 1)];
        });
      },
    },
  };

  return {
    bucket,
    database,
    erasure: new SqlUserErasure(answering, new UserStorage(bucket, OWNER)),
  };
});

/**
 * Asserts that an erasure whose batch answers its first statement with the given rows fails and clears no files.
 */
const expectFailsClosed = Effect.fn('expectFailsClosed')(function* (answer: readonly unknown[]) {
  const { bucket, erasure } = yield* erasureAnswering(answer);

  const failure = yield* eraseUserData().pipe(Effect.provideService(Erasure, erasure), Effect.flip);

  assert.strictEqual(failure._tag, 'OperationError');
  assert.strictEqual(MutableHashMap.size(bucket.objects), 2);
});

describe('An unexpected answer of the batch', () => {
  it.effect('fails the erasure and clears no files for no row', () => {
    return expectFailsClosed([]);
  });

  it.effect('fails the erasure and clears no files for a value that is not a bit', () => {
    return expectFailsClosed([
      {
        blocked: 2,
      },
    ]);
  });

  it.effect('fails the erasure and clears no files for two rows', () => {
    return expectFailsClosed([
      {
        blocked: 0,
      },
      {
        blocked: 0,
      },
    ]);
  });
});
