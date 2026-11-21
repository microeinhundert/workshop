import type { SqlClient } from 'effect/sql/SqlClient';

import { storageAdapters } from '#src/app/stored-user-data.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import type { StoredBucket } from '#tests/helpers/scripted-bucket.ts';

/**
 * The fixture owner's storage adapters over a bucket and a database.
 */
export const ownerAdapters = (bucket: StoredBucket, sql: SqlClient) => {
  return storageAdapters({
    bucket,
    sql,
    userId: OWNER,
  });
};
