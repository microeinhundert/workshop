import { assert, describe, it } from '@effect/vitest';
import { Boolean, Result, Schema } from 'effect';

import { MAX_IMAGE_PIXELS, providerSize, requireUploadDimensions } from '#src/features/drafts/model/image-size-limits.ts';

/**
 * An image side of an upload Studio accepts, in pixels.
 */
const ImageSide = Schema.Int.check(
  Schema.isBetween({
    maximum: 65_535,
    minimum: 256,
  }),
);

/**
 * The short side of an image narrow enough to come near the 1:244 ratio at which shrinking leaves a side too short.
 */
const NarrowSide = Schema.Int.check(
  Schema.isBetween({
    maximum: 300,
    minimum: 256,
  }),
);

describe('Image size limits', () => {
  describe('Provider size', () => {
    it('keeps an image of at most 16 megapixels at its own size', () => {
      assert.deepStrictEqual(
        providerSize({
          height: 4000,
          width: 4000,
        }),
        {
          height: 4000,
          width: 4000,
        },
      );
    });

    it('shrinks a 24-megapixel photo to the largest size of at most 16 megapixels in its aspect ratio', () => {
      assert.deepStrictEqual(
        providerSize({
          height: 4000,
          width: 6000,
        }),
        {
          height: 3265,
          width: 4898,
        },
      );
    });

    it.prop(
      'gives every image a size of at most 16 megapixels within its own',
      {
        height: ImageSide,
        width: ImageSide,
      },
      ({ height, width }) => {
        const size = providerSize({
          height,
          width,
        });

        return Boolean.every([size.width * size.height <= MAX_IMAGE_PIXELS, size.width <= width, size.height <= height]);
      },
    );
  });

  describe('Upload dimensions', () => {
    it('refuses an image so narrow that shrinking it leaves a side shorter than 256 pixels', () => {
      assert.isTrue(Result.isFailure(requireUploadDimensions([65_535, 256])));
    });

    it.prop(
      'accepts a narrow image only when its shrunk size keeps both sides at 256 pixels or more',
      {
        height: ImageSide,
        width: NarrowSide,
      },
      ({ height, width }) => {
        const size = providerSize({
          height,
          width,
        });

        return Result.isFailure(requireUploadDimensions([width, height])) || Boolean.every([size.width >= 256, size.height >= 256]);
      },
    );
  });
});
