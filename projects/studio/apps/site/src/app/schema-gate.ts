import { Context, Effect, Layer, Ref, Semaphore } from 'effect';

import { isSchemaCurrent, type SchemaMigrator } from '#src/shared/model/schema-migrations.ts';
import { SchemaUpdatingError } from '#src/shared/model/studio-failures.ts';

/**
 * Checks a request's database schema before user data is read, failing while migrations are pending.
 */
type SchemaAdmission = (migrator: SchemaMigrator) => Effect.Effect<void, SchemaUpdatingError>;

/**
 * Fails while the database schema does not match the code, or while its status cannot be read.
 */
const checkCurrentSchema = (migrator: SchemaMigrator) => {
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
 * Builds the gate of one isolate. Once a request has seen the schema current, the isolate remembers it: migrations
 * only move the schema forward, and new code starts new isolates. Requests that arrive while the schema is being read
 * wait for that one read behind a permit instead of each reading it; a read that failed or found a migration pending
 * is not remembered, so the next request reads again.
 */
const make = Effect.gen(function* () {
  const isVerified = yield* Ref.make(false);
  const reading = yield* Semaphore.make(1);

  /**
   * Reads the schema unless a request that held the permit before has seen it current.
   */
  const verify = Effect.fnUntraced(function* (migrator: SchemaMigrator) {
    if (yield* Ref.get(isVerified)) {
      return;
    }

    yield* checkCurrentSchema(migrator);
    yield* Ref.set(isVerified, true);
  });

  const admit: SchemaAdmission = Effect.fnUntraced(function* (migrator: SchemaMigrator) {
    if (yield* Ref.get(isVerified)) {
      return;
    }

    yield* Semaphore.withPermit(reading, verify(migrator));
  });

  return admit;
});

/**
 * The schema gate of the isolate: it admits user data only while the database schema matches the code. Its state is
 * shared by every request of the isolate, so the application layer builds it once.
 */
export class SchemaGate extends Context.Service<SchemaGate, SchemaAdmission>()('@microeinhundert/studio-site/app/schema-gate/SchemaGate') {
  static readonly make = make;

  static readonly layer = Layer.effect(this, this.make);
}
