import { storageAdapters } from '#src/app/stored-user-data.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import type { StoredBucket } from '#tests/helpers/scripted-bucket.ts';

/**
 * The fixture owner's storage adapters over a bucket and a database.
 */
export const ownerAdapters = (bucket: StoredBucket, database: RecordDatabase) => {
  return storageAdapters({
    bucket,
    database,
    userId: OWNER,
  });
};
