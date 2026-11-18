import type { R2Bucket } from '@cloudflare/workers-types';

import { R2Compositions } from './r2/compositions.ts';
import { R2Generations } from './r2/generations.ts';
import { R2Images } from './r2/images.ts';
import { R2Results } from './r2/results.ts';
import { UserStorage } from './r2/user-storage.ts';

export function storageAdapters(bucket: R2Bucket, userId: string) {
  const storage = new UserStorage(bucket, userId);
  return {
    storage,
    compositions: new R2Compositions(storage),
    generations: new R2Generations(storage),
    images: new R2Images(storage),
    results: new R2Results(storage),
  };
}
