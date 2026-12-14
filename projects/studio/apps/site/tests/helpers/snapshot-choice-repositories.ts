import { Effect, Schema } from 'effect';
import { findOne } from 'effect/sql/SqlSchema';

import { SqlSnapshotChoices } from '#src/features/snapshots/api/sql-snapshot-choices.ts';
import { UserIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * A row that holds a count.
 */
const CountSchema = Schema.Struct({
  count: Schema.Int,
});

/**
 * The owner's snapshot choices, and another user's on the same fresh migrated database, with how many rejection rows
 * the database keeps.
 */
export const choices = Effect.map(migratedDatabase, (database) => {
  return {
    other: new SqlSnapshotChoices(userRecords(database, UserIdSchema.make('bob'))),
    owner: new SqlSnapshotChoices(userRecords(database, OWNER)),
    rejectionRows: findOne({
      execute: () => {
        return database.sql`SELECT COUNT(*) AS count FROM snapshot_rejections`;
      },
      Request: Schema.Void,
      Result: CountSchema,
    })(),
  };
});
