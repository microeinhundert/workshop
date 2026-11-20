import { OWNER } from '#tests/helpers/addresses.ts';
import type { StoredBucket } from '#tests/helpers/scripted-bucket.ts';
import { storageAdapters } from '@/app/r2-user-data';

/**
 * The fixture owner's storage adapters over a bucket.
 */
export const ownerAdapters = (bucket: StoredBucket) => {
  return storageAdapters(bucket, OWNER);
};
