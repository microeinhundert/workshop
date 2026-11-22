import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';

/**
 * One user's records: the database they are stored in and the user every row a repository reads and writes belongs
 * to. A repository built on it keys every statement by the user, so it can reach no other user's rows.
 */
export interface UserDatabase {
  readonly database: RecordDatabase;
  readonly userId: UserId;
}
