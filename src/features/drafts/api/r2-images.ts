import { Effect, Result } from 'effect';

import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { requireIdentifier } from '@/shared/model/identity';
import type { ImageStore } from '@/shared/model/ports';
import type { ImageBytes } from '@/shared/model/types';

const imagePath = (imageId: string) => {
  return `images/${imageId}`;
};

const requireImagePath = (id: string) => {
  return domain(() => {
    return Result.map(requireIdentifier(id), imagePath);
  });
};

export class R2Images implements ImageStore {
  readonly storage: UserStorage;

  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  get(id: string) {
    return Effect.gen({ self: this }, function* () {
      const path = yield* requireImagePath(id);
      const object = yield* this.storage.blob(path);
      return yield* asset(object);
    });
  }

  put(id: string, image: ImageBytes) {
    return Effect.gen({ self: this }, function* () {
      const path = yield* requireImagePath(id);
      yield* this.storage.putBlob(path, image);
    });
  }
}
