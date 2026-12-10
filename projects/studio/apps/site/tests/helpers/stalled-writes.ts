import { Array, Deferred, Effect, MutableRef, Option, Predicate } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import type { StudioDatabase } from '#src/app/request-database.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';

/**
 * A database write a test holds back: it learns when the statement is about to run and releases it when it chooses.
 */
export interface WriteStall {
  readonly entered: Deferred.Deferred<void>;
  readonly release: Deferred.Deferred<void>;
}

/**
 * The write a database holds back next: the statements it matches and the stall that holds the first of them.
 */
interface ArmedStall {
  readonly pattern: RegExp;
  readonly stall: WriteStall;
}

/**
 * Holds a statement back until its stall is released. It yields first because the web handler registers its abort
 * listener only after it forks the request. A route whose path to the write is synchronous (the connection forms
 * reached through an in-memory database) would announce the write, and run it, before the abort could land; D1 is
 * always asynchronous, so the yield makes the test as late as production is. Routes that already reach the write
 * asynchronously, such as MCP, which reads its body through a promise, are not affected by the extra yield.
 */
const heldBack = <Row, Failure>(statement: Effect.Effect<Row, Failure>, { entered, release }: WriteStall) => {
  return Effect.yieldNow.pipe(Effect.andThen(Deferred.succeed(entered, undefined)), Effect.andThen(Deferred.await(release)), Effect.andThen(statement));
};

/**
 * A stall that holds back the first statement matching the pattern, once armed.
 */
export const newStall = Effect.all(
  {
    entered: Deferred.make<void>(),
    release: Deferred.make<void>(),
  },
  {
    concurrency: 1,
  },
);

/**
 * Whether a call of the database client is a tagged template; any other call, such as the escaping of an identifier, is
 * not a statement.
 */
const isTemplateCall = (call: readonly unknown[]): call is readonly [TemplateStringsArray, ...(readonly unknown[])] => {
  return Array.isArray(call[0]) && Predicate.hasProperty(call[0], 'raw');
};

/**
 * The statement a template call of the database client runs: held back when it matches the armed pattern, which then
 * disarms, and as the client runs it otherwise.
 */
const statementOf = (client: SqlClient, call: readonly [TemplateStringsArray, ...(readonly unknown[])], armed: MutableRef.MutableRef<Option.Option<ArmedStall>>) => {
  const [strings, ...values] = call;
  const statement = client(strings, ...values);
  const holding = MutableRef.get(armed);

  if (Option.isNone(holding) || !holding.value.pattern.test(Array.join(strings, '?'))) {
    return statement;
  }

  MutableRef.set(armed, Option.none());

  return heldBack(statement, holding.value.stall);
};

/**
 * A database client that holds back the statement the armed stall names and runs every other statement as the client it
 * wraps does, and answers the escaping of an identifier as it does.
 */
const stallingClient = (client: SqlClient, armed: MutableRef.MutableRef<Option.Option<ArmedStall>>): SqlClient => {
  return new Proxy(client, {
    apply: (target, _thisArgument, call: readonly unknown[]) => {
      const [identifier] = call;

      if (Predicate.isString(identifier)) {
        return target(identifier);
      }

      if (!isTemplateCall(call)) {
        throw new TypeError('The database client was called without a template or an identifier');
      }

      return statementOf(target, call, armed);
    },
  });
};

/**
 * A database whose next statement matching a pattern waits for the test before it runs, so the test can end the request
 * while the write is under way. `stall` arms the pattern, and the first matching statement after that is held back
 * once; every other statement runs as it does on the database it wraps.
 */
export const stallingWrites = (database: StudioDatabase) => {
  const armed = MutableRef.make(Option.none<ArmedStall>());
  const sql = stallingClient(database.sql, armed);

  const stalling: StudioDatabase = {
    ...database,
    migrator: new SqlSchemaMigrator({
      atomically: database.atomically,
      migrations: SCHEMA_MIGRATIONS,
      sql,
    }),
    sql,
  };

  return {
    database: stalling,
    /**
     * Arms the pattern and answers the stall that holds back the first statement matching it.
     */
    stall: Effect.fnUntraced(function* (pattern: RegExp) {
      const stall = yield* newStall;

      MutableRef.set(
        armed,
        Option.some({
          pattern,
          stall,
        }),
      );

      return stall;
    }),
  };
};
