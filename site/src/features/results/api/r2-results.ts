import { Array, Effect, Option, Predicate } from 'effect';

import type { ObjectMetadata } from '@/shared/api/object-bucket';
import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { presentText } from '@/shared/lib/text';
import type { GenerationRef } from '@/shared/model/identity';
import type { AssetMetadata, ByteRange, Operation, ResultStore } from '@/shared/model/ports';
import { DimensionsSchema, JobSchema } from '@/shared/model/schemas';
import type { Dimensions, ImageBytes } from '@/shared/model/types';

/**
 * Content type reported for a stored object that has none.
 */
const DEFAULT_MIME = 'application/octet-stream';

/**
 * Jobs read per page while checking who still owns a legacy result.
 */
const JOB_PAGE_SIZE = 100;

/**
 * Results written before draft-scoped paths existed live under their request id alone.
 */
const legacyPath = (ref: GenerationRef) => {
  return `results/${ref.requestId}`;
};

/**
 * The stored content type, or the generic binary type when it is missing.
 */
const contentType = (value: string | undefined) => {
  return Option.getOrElse(presentText(value), () => {
    return DEFAULT_MIME;
  });
};

/**
 * Job listing options for one page, continuing from the cursor when there is one.
 */
const jobPageOptions = (cursor: Option.Option<string>) => {
  return Option.match(cursor, {
    onNone: () => {
      return { limit: JOB_PAGE_SIZE };
    },
    onSome: (next) => {
      return { cursor: next, limit: JOB_PAGE_SIZE };
    },
  });
};

/**
 * Reads an object from its draft-scoped path, falling back to the legacy request-id path when it is missing.
 */
const primaryOrLegacy = <Found>(primaryPath: string, ref: GenerationRef, read: (path: string) => Operation<Found | null>) => {
  return Effect.gen(function* () {
    const primary = yield* read(primaryPath);

    if (Predicate.isNotNull(primary)) {
      return primary;
    }

    return yield* read(legacyPath(ref));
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
 * Whether a live job of another draft still references the same request id, and therefore its legacy result.
 */
const hasOtherLiveOwner = (jobs: readonly (typeof JobSchema.Type)[], ref: GenerationRef) => {
  return Array.some(jobs, (job) => {
    return job.status !== 'Deleted' && job.id === ref.requestId && job.draft_id !== ref.draftId;
  });
};

/**
 * Whether another live draft still owns the shared legacy result of this request id, scanning job pages from
 * the cursor onwards.
 */
const isLegacyResultShared = (storage: UserStorage, ref: GenerationRef, cursor: Option.Option<string>): Operation<boolean> => {
  return Effect.gen(function* () {
    const page = yield* storage.list('jobs/', JobSchema, jobPageOptions(cursor));

    if (hasOtherLiveOwner(page.items, ref)) {
      return true;
    }

    const next = presentText(page.cursor);

    if (Option.isNone(next)) {
      return false;
    }

    return yield* isLegacyResultShared(storage, ref, next);
  });
};

export class R2Results implements ResultStore {
  readonly storage: UserStorage;

  /**
   * Binds the store to one user's storage namespace.
   */
  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  /**
   * Reads the original, or a byte range of it, falling back to the legacy request-id path.
   */
  get(ref: GenerationRef, range?: ByteRange) {
    const { storage } = this;
    const primaryPath = this.path(ref);
    const options = rangeOptions(range);

    return Effect.gen(function* () {
      const found = yield* primaryOrLegacy(primaryPath, ref, (path) => {
        return storage.blob(path, options);
      });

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
   * Reads the original's size and type without its body, falling back to the legacy path.
   */
  head(ref: GenerationRef) {
    const { storage } = this;
    const primaryPath = this.path(ref);

    return Effect.gen(function* () {
      const found = yield* primaryOrLegacy(primaryPath, ref, (path) => {
        return storage.metadata(path);
      });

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
   * Deletes the original and its previews; the legacy copy is kept while another draft still uses it.
   */
  remove(ref: GenerationRef): Operation<void> {
    const { storage } = this;
    const primaryPath = this.path(ref);
    const removePreviews = this.removePreviews(ref);

    return Effect.gen(function* () {
      yield* removePreviews;
      yield* storage.remove(primaryPath);
      const legacy = yield* storage.metadata(legacyPath(ref));

      if (Predicate.isNull(legacy) || (yield* isLegacyResultShared(storage, ref, Option.none()))) {
        return;
      }

      yield* storage.remove(legacyPath(ref));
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
    return this.storage.write(`${this.previewPrefix(ref)}${version}/info`, value).pipe(Effect.asVoid);
  }
}
