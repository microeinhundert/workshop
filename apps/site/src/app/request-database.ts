import { Context, Effect, Layer, Option } from 'effect';

import { openD1Database } from '#src/app/d1-database.ts';
import type { Environment } from '#src/app/worker-environment.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { SchemaMigrator } from '#src/shared/model/schema-migrations.ts';

/**
 * One request's database: the SQL client and atomic runner the repositories write through and the migrator of its
 * schema.
 */
export interface StudioDatabase extends RecordDatabase {
  readonly migrator: SchemaMigrator;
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
export class Databases extends Context.Service<Databases, DatabaseOpener>()('@microeinhundert/studio-site/app/request-database/Databases') {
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
