import { Effect, Schema } from 'effect';

import { StorageFailure } from '#src/features/profiles/api/storage-failures.ts';

/**
 * The operations Dayroll uses on a bound Cloudflare D1 statement.
 */
interface Statement {
  readonly all: () => Promise<null | object>;
  readonly first: () => Promise<null | object>;
  readonly run: () => Promise<null | object>;
}

/**
 * Sites injects a D1 binding on each request.
 */
export interface Database {
  readonly prepare: (query: string) => {
    readonly bind: (...values: readonly string[]) => Statement;
  };
}

/**
 * Scope each query to the authenticated user before binding any tool arguments.
 */
export interface Account {
  readonly database: Database;
  readonly owner: string;
}

/**
 * D1 can reject a request before or after preparing the statement.
 */
export const query = (account: Account, operation: keyof Statement, [sql, ...values]: readonly [string, ...string[]]) => {
  return Effect.tryPromise({
    catch: () => {
      return StorageFailure.make();
    },
    try: () => {
      const statement = account.database.prepare(sql).bind(account.owner, ...values);

      return statement[operation]();
    },
  });
};

/**
 * Both stale updates and duplicate creations change zero rows.
 */
const decodeChanges = Schema.decodeUnknownEffect(
  Schema.Struct({
    meta: Schema.Struct({
      changes: Schema.Int,
    }),
  }),
);

/**
 * Whether this invocation changed exactly one row.
 */
export const changed = Effect.fnUntraced(function* (account: Account, sql: string, ...values: readonly string[]) {
  const result = yield* query(account, 'run', [sql, ...values]);
  const { meta } = yield* decodeChanges(result);

  return meta.changes === 1;
});
