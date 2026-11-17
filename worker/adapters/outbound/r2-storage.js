import { UserStorage } from './r2/user-storage.js';
import { R2Compositions } from './r2/compositions.js';
import { R2Generations } from './r2/generations.js';
import { R2Images } from './r2/images.js';
import { R2Results } from './r2/results.js';

export function storageAdapters(bucket, userId) {
  const storage = new UserStorage(bucket, userId);
  return {
    storage,
    compositions: new R2Compositions(storage),
    generations: new R2Generations(storage),
    images: new R2Images(storage),
    results: new R2Results(storage),
  };
}
