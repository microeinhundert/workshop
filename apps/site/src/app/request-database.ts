import { Context, Effect, Layer, Option } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { openD1Database } from '#src/app/d1-database.ts';
import type { Environment } from '#src/app/worker-environment.ts';
import type { SchemaMigrator } from '#src/shared/model/schema-migrations.ts';

/**
 * One request's database: the SQL client the repositories query through and the migrator of its schema.
 */
export interface StudioDatabase {
  readonly migrator: SchemaMigrator;
  readonly sql: SqlClient;
}

/**
 * Opens the database of a request's bindings.
 */
interface DatabaseOpener {
  readonly open: (environment: Environment) => Effect.Effect<StudioDatabase>;
}

/**
 * Opens each request's database. The Worker opens the request's D1 binding; tests replace this service with an
 * in-memory database.
 */
export class Databases extends Context.Service<Databases, DatabaseOpener>()('@studio/site/app/request-database/Databases') {
  static readonly layer = Layer.succeed(
    this,
    this.of({
      open: (environment) => {
        return Option.match(Option.fromUndefinedOr(environment.DB), {
          // The hosting manifest declares the binding, so a Worker without it is misdeployed.
          onNone: () => {
            return Effect.die('The Worker has no D1 binding DB');
          },
          onSome: openD1Database,
        });
      },
    }),
  );
}
