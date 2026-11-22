import { Effect, MutableRef } from 'effect';

import { isSchemaCurrent, type SchemaMigrator } from '#src/shared/model/schema-migrations.ts';
import { SchemaUpdatingError } from '#src/shared/model/studio-failures.ts';

/**
 * Checks a request's database schema before user data is read, failing while migrations are pending.
 */
export type SchemaGate = (migrator: SchemaMigrator) => Effect.Effect<void, SchemaUpdatingError>;

/**
 * Fails while the database schema does not match the code, or while its status cannot be read.
 */
const requireCurrentSchema = (migrator: SchemaMigrator) => {
  return migrator.status.pipe(
    Effect.mapError((cause) => {
      return SchemaUpdatingError.make({
        cause,
        message: 'Studio could not read its database schema',
      });
    }),
    Effect.filterOrFail(isSchemaCurrent, () => {
      return SchemaUpdatingError.make({
        message: 'Studio is updating; try again in a minute',
      });
    }),
    Effect.asVoid,
  );
};

/**
 * Admits user data only while the database schema matches the code. Once a request has seen the schema current, the
 * isolate remembers it: migrations only move the schema forward, and new code starts new isolates.
 */
export const schemaGate = (): SchemaGate => {
  const isVerified = MutableRef.make(false);

  return Effect.fnUntraced(function* (migrator: SchemaMigrator) {
    if (MutableRef.get(isVerified)) {
      return;
    }

    yield* requireCurrentSchema(migrator);

    MutableRef.set(isVerified, true);
  });
};
