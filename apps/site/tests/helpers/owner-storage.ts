import type { StoredBucket } from '@studio/shared/testing/scripted-bucket.ts';

import { storageAdapters } from '#src/app/r2-user-data.ts';
import { OWNER } from '#tests/helpers/addresses.ts';

/**
 * The fixture owner's storage adapters over a bucket.
 */
export const ownerAdapters = (bucket: StoredBucket) => {
  return storageAdapters(bucket, OWNER);
};
