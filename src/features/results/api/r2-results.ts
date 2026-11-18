import { Effect } from 'effect';

import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import type { GenerationRef } from '@/shared/model/identity';
import type { AssetMetadata, ByteRange, Operation, ResultStore } from '@/shared/model/ports';
import { DimensionsSchema, JobSchema } from '@/shared/model/schemas';
import type { Dimensions, ImageBytes } from '@/shared/model/types';

const DEFAULT_MIME = 'application/octet-stream';

const JOB_PAGE_SIZE = 100;

/** Results written before draft-scoped paths existed live under their request id alone. */
const legacyPath = (ref: GenerationRef) => {
  return `results/${ref.requestId}`;
};

const contentType = (value: string | undefined) => {
  if (value === undefined || value === '') {
    return DEFAULT_MIME;
  }
  return value;
};

/** Whether another live draft still owns the shared legacy result of this request id. */
const isLegacyResultShared = Effect.fnUntraced(function* (storage: UserStorage, ref: GenerationRef) {
  let cursor: string | undefined;
  do {
    const page = yield* storage.list('jobs/', JobSchema, { limit: JOB_PAGE_SIZE, ...(cursor === undefined ? {} : { cursor }) });
    const isOwnedElsewhere = page.items.some((job) => {
      return job.status !== 'Deleted' && job.id === ref.requestId && job.draft_id !== ref.draftId;
    });
    if (isOwnedElsewhere) {
      return true;
    }
    cursor = page.cursor ?? undefined;
  } while (cursor !== undefined && cursor !== '');
  return false;
});

export class R2Results implements ResultStore {
  readonly storage: UserStorage;

  constructor(storage: UserStorage) {
    this.storage = storage;
  }

  get(ref: GenerationRef, range?: ByteRange) {
    const { storage } = this;
    const primaryPath = this.path(ref);
    const options = range ? { range } : undefined;
    return Effect.gen(function* () {
      const primary = yield* storage.blob(primaryPath, options);
      const found = primary ?? (yield* storage.blob(legacyPath(ref), options));
      return yield* asset(found);
    });
  }

  getPreview(ref: GenerationRef, key: string) {
    const { storage } = this;
    const previewPath = `${this.previewPrefix(ref)}${key}`;
    return Effect.gen(function* () {
      const found = yield* storage.blob(previewPath);
      return yield* asset(found);
    });
  }

  head(ref: GenerationRef) {
    const { storage } = this;
    const primaryPath = this.path(ref);
    return Effect.gen(function* () {
      const primary = yield* storage.metadata(primaryPath);
      const found = primary ?? (yield* storage.metadata(legacyPath(ref)));
      if (found === null) {
        return null;
      }
      const metadata: AssetMetadata = { mime: contentType(found.httpMetadata?.contentType), size: found.size };
      return metadata;
    });
  }

  path(ref: GenerationRef) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }

  previewInfo(ref: GenerationRef, version: string) {
    return this.storage.read(`${this.previewPrefix(ref)}${version}/info`, DimensionsSchema);
  }

  previewPrefix(ref: GenerationRef) {
    return `previews/${ref.draftId}/${ref.requestId}/`;
  }

  put(ref: GenerationRef, image: ImageBytes) {
    return this.storage.putBlob(this.path(ref), image);
  }

  putPreview(ref: GenerationRef, key: string, image: ImageBytes) {
    return this.storage.putBlob(`${this.previewPrefix(ref)}${key}`, image);
  }

  remove(ref: GenerationRef): Operation<void> {
    const { storage } = this;
    const primaryPath = this.path(ref);
    const removePreviews = this.removePreviews(ref);
    return Effect.gen(function* () {
      yield* removePreviews;
      yield* storage.remove(primaryPath);
      const legacy = yield* storage.metadata(legacyPath(ref));
      if (legacy === null || (yield* isLegacyResultShared(storage, ref))) {
        return;
      }
      yield* storage.remove(legacyPath(ref));
    });
  }

  removePreviews(ref: GenerationRef) {
    return this.storage.removePrefix(this.previewPrefix(ref));
  }

  savePreviewInfo(ref: GenerationRef, version: string, value: Dimensions) {
    return this.storage.write(`${this.previewPrefix(ref)}${version}/info`, value).pipe(Effect.asVoid);
  }
}
