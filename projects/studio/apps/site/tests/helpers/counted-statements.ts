import { Array, MutableRef, Predicate } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import type { StudioDatabase } from '#src/app/request-database.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';

/**
 * Whether a call of the database client is a tagged template, the only way the Site calls it.
 */
const isTemplateCall = (call: readonly unknown[]): call is readonly [TemplateStringsArray, ...(readonly unknown[])] => {
  return Array.isArray(call[0]) && Predicate.hasProperty(call[0], 'raw');
};

/**
 * A database client that records the text of every statement it is asked to run and runs it as the client it wraps
 * does.
 */
const recordingClient = (client: SqlClient, statements: MutableRef.MutableRef<readonly string[]>): SqlClient => {
  return new Proxy(client, {
    apply: (target, _thisArgument, call: readonly unknown[]) => {
      if (!isTemplateCall(call)) {
        throw new TypeError('The database client was called without a template');
      }

      const [strings, ...values] = call;
      MutableRef.update(statements, Array.append(Array.join(strings, '?')));

      return target(strings, ...values);
    },
  });
};

/**
 * A database that counts the statements a test's requests run, by the pattern their text matches; every statement runs
 * as it does on the database it wraps.
 */
export const countingStatements = (database: StudioDatabase) => {
  const statements = MutableRef.make<readonly string[]>([]);
  const sql = recordingClient(database.sql, statements);

  const counted: StudioDatabase = {
    ...database,
    migrator: new SqlSchemaMigrator({
      atomically: database.atomically,
      migrations: SCHEMA_MIGRATIONS,
      sql,
    }),
    sql,
  };

  return {
    /**
     * How many statements matching the pattern ran so far.
     */
    count: (pattern: RegExp) => {
      return Array.filter(MutableRef.get(statements), (text) => {
        return pattern.test(text);
      }).length;
    },
    database: counted,
  };
};
