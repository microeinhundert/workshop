import type { D1Database } from '@cloudflare/workers-types';
import { D1Client } from '@effect/sql-d1';
import { Effect } from 'effect';
import { Reactivity } from 'effect/reactivity';

import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SQL_NAMING } from '#src/shared/api/database/sql-naming.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';

/**
 * Opens a SQL client on the request's D1 binding, with Studio's column naming, its atomic runner, one D1 batch, since
 * D1 runs no transactions, and the schema migrator that applies each migration through it. `D1Client.make` registers no finalizer (it only
 * declares a scope), so the client stays usable after the scope that built it closes.
 */
export const openD1Database = (binding: D1Database) => {
  return Effect.gen(function* () {
    const client = yield* D1Client.make({
      ...SQL_NAMING,
      db: binding,
    }).pipe(Effect.scoped, Effect.provideServiceEffect(Reactivity.Reactivity, Reactivity.make));

    return {
      atomically: client.batch,
      migrator: new SqlSchemaMigrator({
        atomically: client.batch,
        migrations: SCHEMA_MIGRATIONS,
        sql: client,
      }),
      sql: client,
    };
  });
};
