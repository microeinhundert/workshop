import { Effect, Result } from 'effect';

import type { ImageStore } from '@/features/drafts/model/image-store';
import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/domain-effect';
import { requireIdentifier } from '@/shared/model/identifiers';
import type { ImageBytes } from '@/shared/model/images';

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
   * Loads an image's stored asset.
   */
  readonly get = Effect.fn('R2Images.get')({ self: this }, function* (id: string) {
    const path = yield* requireImagePath(id);
    const object = yield* this.storage.blob(path);

    return yield* asset(object);
  });

  /**
   * Stores an image's bytes under the given id.
   */
  readonly put = Effect.fn('R2Images.put')({ self: this }, function* (id: string, image: ImageBytes) {
    const path = yield* requireImagePath(id);
    yield* this.storage.putBlob(path, image);
  });

  /**
   * Stores images in the given user storage.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
}
