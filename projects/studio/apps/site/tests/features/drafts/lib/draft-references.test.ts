import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect, Function, MutableHashMap, Number, Option, Ref } from 'effect';

import { BoundedReferencePreview } from '#src/features/drafts/api/bounded-reference-preview.ts';
import { previewAsset } from '#src/features/drafts/lib/draft-references.ts';
import type { ImageStore } from '#src/features/drafts/model/image-store.ts';
import { CARD_THUMBNAIL } from '#src/features/drafts/model/reference-preview.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import { assetOfBytes, type StoredAsset } from '#src/shared/model/stored-asset.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';

/**
 * A stored reference larger than a thumbnail, so its preview has to be rendered.
 */
const ORIGINAL = png({
  height: 1600,
  width: 3200,
});

/**
 * An image store that keeps only previews, which is all a preview reads and writes.
 */
const previewStore = (cached: MutableHashMap.MutableHashMap<string, ImageBytes>): ImageStore => {
  return {
    get: Function.constant(Effect.succeedNone),
    getPreview: (id, key) => {
      return Effect.sync(() => {
        return Option.map(MutableHashMap.get(cached, `${id}/${key}`), ({ data, mime }) => {
          return assetOfBytes(data, mime);
        });
      });
    },
    put: Function.constant(Effect.void),
    putPreview: (id, key, image) => {
      return Effect.sync(() => {
        MutableHashMap.set(cached, `${id}/${key}`, image);
      });
    },
    remove: Function.constant(Effect.void),
  };
};

describe(
  'Preview of a stored reference',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.live('renders the preview once when two requests ask for one image at the same time', () => {
      return Effect.gen(function* () {
        const reads = yield* Ref.make(0);

        const original = Ref.update(reads, Number.increment).pipe(Effect.as<StoredAsset>(assetOfBytes(ORIGINAL, 'image/png')));

        const permit = yield* CodecPermit.make;

        const services = {
          images: previewStore(MutableHashMap.empty()),
          previews: new BoundedReferencePreview(permit),
        };

        const request = previewAsset(services, CARD_THUMBNAIL, {
          id: ImageIdSchema.make('image-1'),
          original,
        });

        const [first, second] = yield* Effect.all([request, request], {
          concurrency: 2,
        });

        const bytes = yield* Effect.all([first.readBytes, second.readBytes], {
          concurrency: 1,
        });

        const count = yield* Ref.get(reads);

        assert.strictEqual(count, 1);
        assert.deepStrictEqual(bytes[0], bytes[1]);
      });
    });
  },
);
