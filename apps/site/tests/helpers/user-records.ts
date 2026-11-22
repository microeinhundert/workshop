import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';

/**
 * One user's records in a database, as the record repositories take them.
 */
export const userRecords = (database: RecordDatabase, userId: UserId): UserDatabase => {
  return {
    database,
    userId,
  };
};
