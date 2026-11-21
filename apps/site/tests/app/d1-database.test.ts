import { NodeServices } from '@effect/platform-node';
import { D1Client } from '@effect/sql-d1';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';
import { Reactivity } from 'effect/reactivity';

import { openD1Database } from '#src/app/d1-database.ts';
import { SQL_NAMING } from '#src/shared/api/database/sql-naming.ts';
import { localD1 } from '#tests/helpers/local-d1.ts';
import { tableNames } from '#tests/helpers/table-names.ts';

/**
 * Time a test may take to start workerd and run its statements.
 */
const WORKERD_TIMEOUT = 30_000;

layer(NodeServices.layer, {
  timeout: WORKERD_TIMEOUT,
})('D1 database', (it) => {
  it.effect(
    'migrates a D1 database to the code’s schema through a client whose opening scope has closed',
    () => {
      return Effect.gen(function* () {
        const binding = yield* localD1;
        // `openD1Database` closes the scope `D1Client.make` ran in before it returns; migrating afterwards guards the
        // reliance on `D1Client.make` registering no finalizer that would close the client with that scope.
        const database = yield* openD1Database(binding);

        const before = yield* database.migrator.status;
        const unmigratedTables = yield* tableNames(database.sql);

        assert.lengthOf(before.applied, 0);
        assert.notInclude(unmigratedTables, 'schema_migrations');
        const status = yield* database.migrator.migrate;

        assert.deepStrictEqual(status.pending, []);
        const tables = yield* tableNames(database.sql);

        assert.include(tables, 'generations');
      });
    },
    WORKERD_TIMEOUT,
  );

  it.effect(
    'rolls back a whole batch when one of its statements fails',
    () => {
      return Effect.gen(function* () {
        const binding = yield* localD1;

        const client = yield* D1Client.make({
          ...SQL_NAMING,
          db: binding,
        }).pipe(Effect.provideServiceEffect(Reactivity.Reactivity, Reactivity.make));

        yield* Effect.flip(client.batch([client`CREATE TABLE tags (id TEXT PRIMARY KEY)`, client`INSERT INTO missing_table VALUES (1)`]));

        const tables = yield* tableNames(client);

        assert.notInclude(tables, 'tags');
      });
    },
    WORKERD_TIMEOUT,
  );
});
