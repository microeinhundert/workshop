import { Effect, String } from 'effect';

import type { ImageStore } from '#src/features/drafts/model/image-store.ts';
import { asset } from '#src/shared/api/r2-asset.ts';
import type { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import type { ImageId } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { PreviewKey } from '#src/shared/model/preview-key.ts';

/**
 * Storage path of an uploaded image, which its id keeps inside the images prefix.
 */
const imagePath = (imageId: ImageId) => {
  return `images/${imageId}`;
};

/**
 * Storage prefix under which every preview rendered from an uploaded image is cached.
 */
const imagePreviewPrefix = (imageId: ImageId) => {
  return `image-previews/${imageId}/`;
};

/**
 * Storage path of a preview rendered from an uploaded image, under the image's own prefix of previews.
 */
const imagePreviewPath = (imageId: ImageId, key: PreviewKey) => {
  return String.concat(imagePreviewPrefix(imageId), key);
};

/**
 * Image store backed by the user's R2 storage: uploads under `images/` and the previews rendered from them under
 * `image-previews/`.
 */
export class R2Images implements ImageStore {
  readonly storage: UserStorage;

  /**
   * Loads an image's stored asset.
   */
  readonly get = Effect.fn('R2Images.get')(
    {
      self: this,
    },
    function* (id: ImageId) {
      const object = yield* this.storage.blob(imagePath(id));

      return yield* asset(object);
    },
  );

  /**
   * Loads a cached preview of an image by its versioned key.
   */
  readonly getPreview = Effect.fn('R2Images.getPreview')(
    {
      self: this,
    },
    function* (id: ImageId, key: PreviewKey) {
      const object = yield* this.storage.blob(imagePreviewPath(id, key));

      return yield* asset(object);
    },
  );

  /**
   * Stores an image's bytes under the given id.
   */
  readonly put = Effect.fn('R2Images.put')(
    {
      self: this,
    },
    function* (id: ImageId, image: ImageBytes) {
      yield* this.storage.putBlob(imagePath(id), image);
    },
  );

  /**
   * Deletes an image's previews and then the image itself; deleting one that is not stored succeeds.
   */
  readonly remove = Effect.fn('R2Images.remove')(
    {
      self: this,
    },
    function* (id: ImageId) {
      yield* this.storage.removePrefix(imagePreviewPrefix(id));
      yield* this.storage.remove(imagePath(id));
    },
  );

  /**
   * Stores images in the given user storage.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Caches a preview rendered from an image under its versioned key.
   */
  putPreview(id: ImageId, key: PreviewKey, image: ImageBytes) {
    return this.storage.putBlob(imagePreviewPath(id, key), image);
  }
}
