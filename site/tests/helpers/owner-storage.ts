import type { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { storageAdapters } from '@/app/r2-user-data';

/**
 * The fixture owner's storage adapters over a bucket.
 */
export const ownerAdapters = (bucket: MemoryBucket) => {
  return storageAdapters(bucket, OWNER);
};
