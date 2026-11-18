import { R2Compositions } from '@/features/drafts/api/r2-compositions';
import { R2Images } from '@/features/drafts/api/r2-images';
import { R2Generations } from '@/features/generations/api/r2-generations';
import { R2Results } from '@/features/results/api/r2-results';
import type { ObjectBucket } from '@/shared/api/object-bucket';
import { UserStorage } from '@/shared/api/r2-user-storage';

/**
 * Binds every R2-backed repository to one user's storage namespace, so no adapter can reach another user's keys.
 */
export const storageAdapters = (bucket: ObjectBucket, userId: string) => {
  const storage = new UserStorage(bucket, userId);

  return {
    compositions: new R2Compositions(storage),
    generations: new R2Generations(storage),
    images: new R2Images(storage),
    results: new R2Results(storage),
    storage,
  };
};
