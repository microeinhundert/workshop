import { Effect, Option } from 'effect';

import { asset, assetMetadata } from '#src/shared/api/r2-asset.ts';
import type { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { storedRecord } from '#src/shared/api/stored-record.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { type Dimensions, DimensionsSchema, type ImageBytes } from '#src/shared/model/images.ts';
import type { ResultStore } from '#src/shared/model/result-store.ts';
import type { ByteRange } from '#src/shared/model/stored-asset.ts';

/**
 * The stored dimensions of a preview, as a JSON record.
 */
const DIMENSIONS_RECORD = storedRecord(DimensionsSchema);

/**
 * Read options for an optional byte range; a full read passes none.
 */
const rangeOptions = (range: ByteRange | undefined) => {
  return Option.getOrUndefined(
    Option.map(Option.fromUndefinedOr(range), (bytes) => {
      return {
        range: bytes,
      };
    }),
  );
};

/**
 * Stores generation originals, cached previews and their dimensions under draft-scoped keys.
 */
export class R2Results implements ResultStore {
  readonly storage: UserStorage;

  /**
   * Reads the original, or a byte range of it.
   */
  readonly get = Effect.fn('R2Results.get')(
    {
      self: this,
    },
    function* (ref: GenerationRef, range?: ByteRange) {
      const found = yield* this.storage.blob(this.path(ref), rangeOptions(range));

      return yield* asset(found);
    },
  );

  /**
   * Reads a cached preview by its versioned key.
   */
  readonly getPreview = Effect.fn('R2Results.getPreview')(
    {
      self: this,
    },
    function* (ref: GenerationRef, key: string) {
      const found = yield* this.storage.blob(`${this.previewPrefix(ref)}${key}`);

      return yield* asset(found);
    },
  );

  /**
   * Deletes the original and its previews.
   */
  readonly remove = Effect.fn('R2Results.remove')(
    {
      self: this,
    },
    function* (ref: GenerationRef) {
      yield* this.removePreviews(ref);
      yield* this.storage.remove(this.path(ref));
    },
  );

  /**
   * Binds the store to one user's storage namespace.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Reads the original's size and type without its body.
   */
  head(ref: GenerationRef) {
    return this.storage.metadata(this.path(ref)).pipe(Effect.map(Option.map(assetMetadata)));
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
    return this.storage.read(`${this.previewPrefix(ref)}${version}/info`, DIMENSIONS_RECORD);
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
   * Deletes every cached preview of a generation.
   */
  removePreviews(ref: GenerationRef) {
    return this.storage.removePrefix(this.previewPrefix(ref));
  }

  /**
   * Caches the dimensions of an original for one preview version.
   */
  savePreviewInfo(ref: GenerationRef, version: string, value: Dimensions) {
    return this.storage
      .write({
        path: `${this.previewPrefix(ref)}${version}/info`,
        record: DIMENSIONS_RECORD,
        value,
      })
      .pipe(Effect.asVoid);
  }
}
