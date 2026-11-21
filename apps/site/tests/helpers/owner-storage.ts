import { storageAdapters } from '#src/app/r2-user-data.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import type { StoredBucket } from '#tests/helpers/scripted-bucket.ts';

/**
 * The fixture owner's storage adapters over a bucket.
 */
export const ownerAdapters = (bucket: StoredBucket) => {
  return storageAdapters(bucket, OWNER);
};
