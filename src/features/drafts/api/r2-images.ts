import { Effect, Result } from 'effect';

import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { requireIdentifier } from '@/shared/model/identity';
import type { ImageStore } from '@/shared/model/ports';
import type { ImageBytes } from '@/shared/model/schemas';

/**
 * Storage path of an uploaded image.
 */
const imagePath = (imageId: string) => {
  return `images/${imageId}`;
};

/**
 * Validates an image id and returns its storage path, so untrusted ids cannot escape the
 * images prefix.
 */
const requireImagePath = (id: string) => {
  return domain(() => {
    return Result.map(requireIdentifier(id), imagePath);
  });
};

/**
 * Image store backed by the user's R2 storage.
 */
export class R2Images implements ImageStore {
  readonly storage: UserStorage;

  /**
   * Stores images in the given user storage.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Loads an image's stored asset.
   */
  get(id: string) {
    return Effect.gen({ self: this }, function* () {
      const path = yield* requireImagePath(id);
      const object = yield* this.storage.blob(path);

      return yield* asset(object);
    });
  }

  /**
   * Stores an image's bytes under the given id.
   */
  put(id: string, image: ImageBytes) {
    return Effect.gen({ self: this }, function* () {
      const path = yield* requireImagePath(id);
      yield* this.storage.putBlob(path, image);
    });
  }
}
