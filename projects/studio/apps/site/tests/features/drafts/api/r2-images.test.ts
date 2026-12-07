import { assert, it } from '@effect/vitest';
import { Effect, MutableHashMap, Option } from 'effect';

import { R2Images } from '#src/features/drafts/api/r2-images.ts';
import { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';

/**
 * The upload that is removed and the one beside it.
 */
const [REMOVED, KEPT] = [ImageIdSchema.make('removed'), ImageIdSchema.make('kept')];

/**
 * The key both uploads' previews are cached under.
 */
const PREVIEW = PreviewKeySchema.make('tile-640');

/**
 * Bytes of any stored image.
 */
const BYTES = {
  data: new Uint8Array(1),
  mime: 'image/png',
};

/**
 * Stores both uploads with a preview each, in a fresh bucket.
 */
const stored = Effect.gen(function* () {
  const bucket = new MemoryBucket();
  const images = new R2Images(new UserStorage(bucket, OWNER));

  yield* Effect.forEach(
    [REMOVED, KEPT],
    (id) => {
      return images.put(id, BYTES).pipe(Effect.andThen(images.putPreview(id, PREVIEW, BYTES)));
    },
    {
      concurrency: 1,
    },
  );

  return {
    bucket,
    images,
  };
});

it.effect('removes an upload and its previews and leaves the others', () => {
  return Effect.gen(function* () {
    const { bucket, images } = yield* stored;

    yield* images.remove(REMOVED);

    assert.strictEqual(MutableHashMap.size(bucket.objects), 2);
    const upload = yield* images.get(KEPT);
    const preview = yield* images.getPreview(KEPT, PREVIEW);
    assert.isTrue(Option.isSome(upload));
    assert.isTrue(Option.isSome(preview));
  });
});

it.effect('removes an upload that is not stored without failing', () => {
  return Effect.gen(function* () {
    const { images } = yield* stored;

    yield* images.remove(ImageIdSchema.make('missing'));
  });
});
