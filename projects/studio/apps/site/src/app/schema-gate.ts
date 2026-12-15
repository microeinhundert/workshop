import { Context, Duration, Effect, Layer, Ref } from 'effect';

import { fairPermitLine } from '#src/shared/lib/fair-permit-line.ts';
import { isSchemaCurrent, type SchemaMigrator } from '#src/shared/model/schema-migrations.ts';
import { SchemaUpdatingError } from '#src/shared/model/studio-failures.ts';

/**
 * Checks a request's database schema before user data is read, failing while migrations are pending.
 */
type SchemaAdmission = (migrator: SchemaMigrator) => Effect.Effect<void, SchemaUpdatingError>;

/**
 * How often a request waiting for the schema read of another looks whether that read has ended.
 */
export const READ_CHECK_INTERVAL = Duration.millis(50);

/**
 * How long a read of the schema may take before its request fails as updating: below the wait of the requests behind
 * it, so a read that never answers frees the line for the next request before they give up. It leaves room for the
 * first read of a cold isolate, which also opens the database connection, so that a healthy start is not failed as
 * updating.
 */
export const READ_TIMEOUT = Duration.seconds(15);

/**
 * How long a request waits in the line for its turn to read: two full reads, so a request queued behind a read that
 * timed out waits for the read of the request behind that one as well, which gets its own whole `READ_TIMEOUT`, and the
 * third request, whose wait ends when that read finds the schema current, is admitted by it instead of failing as
 * updating. Each hand-off from one reader to the next takes up to one check interval.
 */
const READ_LINE_MAX_WAIT = Duration.sum(Duration.times(READ_TIMEOUT, 2), Duration.times(READ_CHECK_INTERVAL, 2));

/**
 * The line of requests that read the schema: one reads, the others wait for it at most `READ_LINE_MAX_WAIT`, and a
 * reader that stopped without leaving the line gives its place up once it could no longer be reading: after the longest
 * wait, one `READ_TIMEOUT` of reading and a check interval.
 */
const READ_LINE = {
  checkInterval: READ_CHECK_INTERVAL,
  maxWait: READ_LINE_MAX_WAIT,
  permits: 1,
  staleAge: Duration.sum(READ_LINE_MAX_WAIT, Duration.sum(READ_TIMEOUT, READ_CHECK_INTERVAL)),
};

/**
 * The failure of a request while the schema does not match the code, or while it waited too long for its status.
 */
const updating = () => {
  return SchemaUpdatingError.make({
    message: 'Studio is updating; try again in a minute',
  });
};

/**
 * Fails while the database schema does not match the code, or while its status cannot be read within `READ_TIMEOUT`.
 */
const checkCurrentSchema = (migrator: SchemaMigrator) => {
  return migrator.status.pipe(
    Effect.timeout(READ_TIMEOUT),
    Effect.mapError((cause) => {
      return SchemaUpdatingError.make({
        cause,
        message: 'Studio could not read its database schema',
      });
    }),
    Effect.filterOrFail(isSchemaCurrent, updating),
    Effect.asVoid,
  );
};

/**
 * Builds the gate of one isolate. Once a request has seen the schema current, the isolate remembers it: migrations
 * only move the schema forward, and new code starts new isolates. Requests that arrive while the schema is being read
 * wait for that one read in a fair permit line instead of each reading it, and fail as updating when it takes too
 * long; a read that failed or found a migration pending is not remembered, so the next request reads again.
 */
const make = Effect.gen(function* () {
  const isVerified = yield* Ref.make(false);
  const readLine = yield* fairPermitLine(READ_LINE);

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

  /**
   * Admits a request at once when the schema was seen current, and otherwise after the one read in the line.
   */
  const admit: SchemaAdmission = Effect.fnUntraced(function* (migrator: SchemaMigrator) {
    if (yield* Ref.get(isVerified)) {
      return;
    }

    yield* readLine.withPermit(updating)(verify(migrator));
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
