import { Effect } from 'effect';

import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import type { GenerationRef } from '@/shared/model/identity';
import type { ByteRange, Operation, ResultStore } from '@/shared/model/ports';
import { DimensionsSchema, JobSchema } from '@/shared/model/schemas';
import type { Dimensions, ImageBytes } from '@/shared/model/types';

export class R2Results implements ResultStore {
  readonly storage: UserStorage;
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
  get(ref: GenerationRef, range?: ByteRange) {
    const options = range ? { range } : undefined;
    return this.storage.blob(this.path(ref), options).pipe(
      Effect.flatMap((found) => (found ? Effect.succeed(found) : this.storage.blob(`results/${ref.requestId}`, options))),
      Effect.flatMap(asset),
    );
  }
  getPreview(ref: GenerationRef, key: string) {
    return this.storage.blob(this.previewPrefix(ref) + key).pipe(Effect.flatMap(asset));
  }
  head(ref: GenerationRef) {
    return this.storage.metadata(this.path(ref)).pipe(
      Effect.flatMap((found) => (found ? Effect.succeed(found) : this.storage.metadata(`results/${ref.requestId}`))),
      Effect.map((value) =>
        value
          ? {
              mime: value.httpMetadata?.contentType || 'application/octet-stream',
              size: value.size,
            }
          : null,
      ),
    );
  }
  path(ref: GenerationRef) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }
  previewInfo(ref: GenerationRef, version: string) {
    return this.storage.read(this.previewPrefix(ref) + version + '/info', DimensionsSchema);
  }
  previewPrefix(ref: GenerationRef) {
    return `previews/${ref.draftId}/${ref.requestId}/`;
  }
  put(ref: GenerationRef, image: ImageBytes) {
    return this.storage.putBlob(this.path(ref), image);
  }
  putPreview(ref: GenerationRef, key: string, image: ImageBytes) {
    return this.storage.putBlob(this.previewPrefix(ref) + key, image);
  }
  remove(ref: GenerationRef): Operation<void> {
    const self = this;
    return Effect.gen(function* () {
      yield* self.removePreviews(ref);
      yield* self.storage.remove(self.path(ref));
      if (!(yield* self.storage.metadata(`results/${ref.requestId}`))) return;
      let cursor: string | undefined;
      do {
        const page = yield* self.storage.list('jobs/', JobSchema, {
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        if (page.items.some((job) => job.status !== 'Deleted' && job.id === ref.requestId && job.draft_id !== ref.draftId)) return;
        cursor = page.cursor ?? undefined;
      } while (cursor);
      yield* self.storage.remove(`results/${ref.requestId}`);
    });
  }
  removePreviews(ref: GenerationRef) {
    return this.storage.removePrefix(this.previewPrefix(ref));
  }
  savePreviewInfo(ref: GenerationRef, version: string, value: Dimensions) {
    return this.storage.write(this.previewPrefix(ref) + version + '/info', value).pipe(Effect.asVoid);
  }
}
