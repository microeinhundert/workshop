import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect, Option } from 'effect';

import { BoundedReferencePreview } from '#src/features/drafts/api/bounded-reference-preview.ts';
import { MAX_PREVIEW_SIDE, MAX_THUMBNAIL_SIDE } from '#src/features/drafts/model/reference-preview.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { dimensionsOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';

/**
 * A stored landscape reference larger than a preview.
 */
const LANDSCAPE = png({
  height: 1600,
  width: 3200,
});

/**
 * A stored portrait reference larger than a preview.
 */
const PORTRAIT = png({
  height: 3200,
  width: 1600,
});

/**
 * A stored reference that already fits a preview.
 */
const SMALL = png({
  height: 384,
  width: 512,
});

/**
 * Renders the preview of a stored PNG reference.
 */
const previewOf = (data: Uint8Array, maxSide = MAX_PREVIEW_SIDE) => {
  return Effect.flatMap(CodecPermit.make, (permit) => {
    return new BoundedReferencePreview(permit)
      .render(
        Effect.succeed({
          data,
          mime: 'image/png',
        }),
        maxSide,
        Effect.succeed(true),
      )
      .pipe(Effect.map(Option.getOrThrow));
  });
};

describe(
  'Bounded reference preview',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('scales a landscape reference down to the preview bound on its width', () => {
      return Effect.gen(function* () {
        const preview = yield* previewOf(LANDSCAPE);

        assert.strictEqual(preview.mime, 'image/jpeg');
        assert.deepStrictEqual(dimensionsOf(preview.data), [MAX_PREVIEW_SIDE, MAX_PREVIEW_SIDE / 2]);
      });
    });

    it.effect('scales a portrait reference down to the preview bound on its height', () => {
      return Effect.gen(function* () {
        const preview = yield* previewOf(PORTRAIT);

        assert.deepStrictEqual(dimensionsOf(preview.data), [MAX_PREVIEW_SIDE / 2, MAX_PREVIEW_SIDE]);
      });
    });

    it.effect('scales a large reference down to the thumbnail bound on its longer side', () => {
      return Effect.gen(function* () {
        const landscape = yield* previewOf(LANDSCAPE, MAX_THUMBNAIL_SIDE);
        const portrait = yield* previewOf(PORTRAIT, MAX_THUMBNAIL_SIDE);

        assert.deepStrictEqual(dimensionsOf(landscape.data), [MAX_THUMBNAIL_SIDE, MAX_THUMBNAIL_SIDE / 2]);
        assert.deepStrictEqual(dimensionsOf(portrait.data), [MAX_THUMBNAIL_SIDE / 2, MAX_THUMBNAIL_SIDE]);
      });
    });

    it.effect('delivers a reference that already fits unchanged', () => {
      return Effect.gen(function* () {
        const preview = yield* previewOf(SMALL);

        assert.deepStrictEqual(preview, {
          data: SMALL,
          mime: 'image/png',
        });
      });
    });
  },
);
