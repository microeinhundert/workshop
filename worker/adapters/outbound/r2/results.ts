import { Effect } from 'effect';
import { asset } from './asset.ts';
import { DimensionsSchema, JobSchema } from '../../../domain/schemas.ts';
import type { GenerationRef } from '../../../domain/identity.ts';
import type { ImageBytes, Dimensions } from '../../../domain/types.ts';
import type { ResultStore, ByteRange, Operation } from '../../../application/ports.ts';
import type { UserStorage } from './user-storage.ts';
export class R2Results implements ResultStore {
  readonly storage: UserStorage;
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
  path(ref: GenerationRef) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }
  get(ref: GenerationRef, range?: ByteRange) {
    const options = range ? { range } : undefined;
    return this.storage.blob(this.path(ref), options).pipe(
      Effect.flatMap((found) =>
        found
          ? Effect.succeed(found)
          : this.storage.blob(`results/${ref.requestId}`, options),
      ),
      Effect.flatMap(asset),
    );
  }
  head(ref: GenerationRef) {
    return this.storage.metadata(this.path(ref)).pipe(
      Effect.flatMap((found) =>
        found
          ? Effect.succeed(found)
          : this.storage.metadata(`results/${ref.requestId}`),
      ),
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
  put(ref: GenerationRef, image: ImageBytes) {
    return this.storage.putBlob(this.path(ref), image);
  }
  previewPrefix(ref: GenerationRef) {
    return `previews/${ref.draftId}/${ref.requestId}/`;
  }
  getPreview(ref: GenerationRef, key: string) {
    return this.storage.blob(this.previewPrefix(ref) + key).pipe(Effect.flatMap(asset));
  }
  putPreview(ref: GenerationRef, key: string, image: ImageBytes) {
    return this.storage.putBlob(this.previewPrefix(ref) + key, image);
  }
  previewInfo(ref: GenerationRef, version: string) {
    return this.storage.read(
      this.previewPrefix(ref) + version + '/info',
      DimensionsSchema,
    );
  }
  savePreviewInfo(ref: GenerationRef, version: string, value: Dimensions) {
    return this.storage
      .write(this.previewPrefix(ref) + version + '/info', value)
      .pipe(Effect.asVoid);
  }
  removePreviews(ref: GenerationRef) {
    return this.storage.removePrefix(this.previewPrefix(ref));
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
        if (
          page.items.some(
            (job) =>
              job.status !== 'Deleted' &&
              job.id === ref.requestId &&
              job.draft_id !== ref.draftId,
          )
        )
          return;
        cursor = page.cursor ?? undefined;
      } while (cursor);
      yield* self.storage.remove(`results/${ref.requestId}`);
    });
  }
}
