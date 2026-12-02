import { Effect, Option, pipe, String } from 'effect';

import type { SqlPreviewDimensions } from '#src/features/results/api/sql-preview-dimensions.ts';
import { asset, assetMetadata } from '#src/shared/api/r2-asset.ts';
import type { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import type { PreviewKey } from '#src/shared/model/preview-key.ts';
import type { ResultStore } from '#src/shared/model/result-store.ts';
import type { ByteRange } from '#src/shared/model/stored-asset.ts';

/**
 * Read options for an optional byte range; a full read passes none.
 */
const rangeOptions = (range: ByteRange | undefined) => {
  return pipe(
    range,
    Option.fromUndefinedOr,
    Option.map((bytes) => {
      return {
        range: bytes,
      };
    }),
    Option.getOrUndefined,
  );
};

/**
 * Stores generation originals and cached previews in R2 under draft-scoped keys, and the dimensions of each preview
 * version in the database.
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

      return yield* asset(found, range);
    },
  );

  /**
   * Reads a cached preview by its versioned key.
   */
  readonly getPreview = Effect.fn('R2Results.getPreview')(
    {
      self: this,
    },
    function* (ref: GenerationRef, key: PreviewKey) {
      const found = yield* this.storage.blob(String.concat(this.previewPrefix(ref), key));

      return yield* asset(found);
    },
  );

  readonly previewDimensions: SqlPreviewDimensions;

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
   * Binds the store to one user's storage namespace and preview dimensions.
   */
  constructor(storage: UserStorage, previewDimensions: SqlPreviewDimensions) {
    this.previewDimensions = previewDimensions;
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
    return this.previewDimensions.get(ref, version);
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
  putPreview(ref: GenerationRef, key: PreviewKey, image: ImageBytes) {
    return this.storage.putBlob(String.concat(this.previewPrefix(ref), key), image);
  }

  /**
   * Deletes every cached preview of a generation and forgets their dimensions.
   */
  removePreviews(ref: GenerationRef) {
    return this.storage.removePrefix(this.previewPrefix(ref)).pipe(Effect.andThen(this.previewDimensions.remove(ref)));
  }

  /**
   * Caches the dimensions of an original for one preview version.
   */
  savePreviewInfo(ref: GenerationRef, version: string, value: Dimensions) {
    return this.previewDimensions.save(ref, version, value);
  }
}
