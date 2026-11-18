import { Effect, Option } from 'effect';

import type { ObjectMetadata } from '@/shared/api/object-bucket';
import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { presentText } from '@/shared/lib/text';
import type { GenerationRef } from '@/shared/model/identity';
import type { AssetMetadata, ByteRange, ResultStore } from '@/shared/model/ports';
import { type Dimensions, DimensionsSchema, type ImageBytes } from '@/shared/model/schemas';

/**
 * Content type reported for a stored object that has none.
 */
const DEFAULT_MIME = 'application/octet-stream';

/**
 * The stored content type, or the generic binary type when it is missing.
 */
const contentType = (value: string | undefined) => {
  return Option.getOrElse(presentText(value), () => {
    return DEFAULT_MIME;
  });
};

/**
 * Read options for an optional byte range; a full read passes none.
 */
const rangeOptions = (range: ByteRange | undefined) => {
  return Option.getOrUndefined(
    Option.map(Option.fromUndefinedOr(range), (bytes) => {
      return { range: bytes };
    }),
  );
};

/**
 * Size and type of a stored object, as the result store reports them.
 */
const assetMetadata = (object: ObjectMetadata): AssetMetadata => {
  return { mime: contentType(object.httpMetadata?.contentType), size: object.size };
};

/**
 * Stores generation originals, cached previews and their dimensions under draft-scoped keys.
 */
export class R2Results implements ResultStore {
  readonly storage: UserStorage;

  /**
   * Binds the store to one user's storage namespace.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Reads the original, or a byte range of it.
   */
  get(ref: GenerationRef, range?: ByteRange) {
    return Effect.gen({ self: this }, function* () {
      const found = yield* this.storage.blob(this.path(ref), rangeOptions(range));

      return yield* asset(found);
    });
  }

  /**
   * Reads a cached preview by its versioned key.
   */
  getPreview(ref: GenerationRef, key: string) {
    const { storage } = this;
    const previewPath = `${this.previewPrefix(ref)}${key}`;

    return Effect.gen(function* () {
      const found = yield* storage.blob(previewPath);

      return yield* asset(found);
    });
  }

  /**
   * Reads the original's size and type without its body.
   */
  head(ref: GenerationRef) {
    return Effect.gen({ self: this }, function* () {
      const found = yield* this.storage.metadata(this.path(ref));

      return Option.fromNullOr(found).pipe(Option.map(assetMetadata), Option.getOrNull);
    });
  }

  /**
   * The draft-scoped object key of a generation's original.
   */
  path(ref: GenerationRef) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }

  /**
   * Reads the cached dimensions of an original for one preview version.
   */
  previewInfo(ref: GenerationRef, version: string) {
    return this.storage.read(`${this.previewPrefix(ref)}${version}/info`, DimensionsSchema);
  }

  /**
   * The key prefix under which all previews of a generation are cached.
   */
  previewPrefix(ref: GenerationRef) {
    return `previews/${ref.draftId}/${ref.requestId}/`;
  }

  /**
   * Stores a generation's original under its draft-scoped key.
   */
  put(ref: GenerationRef, image: ImageBytes) {
    return this.storage.putBlob(this.path(ref), image);
  }

  /**
   * Caches a rendered preview under its versioned key.
   */
  putPreview(ref: GenerationRef, key: string, image: ImageBytes) {
    return this.storage.putBlob(`${this.previewPrefix(ref)}${key}`, image);
  }

  /**
   * Deletes the original and its previews.
   */
  remove(ref: GenerationRef) {
    return Effect.gen({ self: this }, function* () {
      yield* this.removePreviews(ref);
      yield* this.storage.remove(this.path(ref));
    });
  }

  /**
   * Deletes every cached preview of a generation.
   */
  removePreviews(ref: GenerationRef) {
    return this.storage.removePrefix(this.previewPrefix(ref));
  }

  /**
   * Caches the dimensions of an original for one preview version.
   */
  savePreviewInfo(ref: GenerationRef, version: string, value: Dimensions) {
    return this.storage.write({ path: `${this.previewPrefix(ref)}${version}/info`, schema: DimensionsSchema, value }).pipe(Effect.asVoid);
  }
}
