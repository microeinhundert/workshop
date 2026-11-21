import { Effect, Layer, Struct } from 'effect';

import { normalizeImage } from '#src/features/drafts/api/upload-normalization.ts';
import { ImageNormalizer, type UprightImages } from '#src/features/drafts/model/image-normalizer.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';

/**
 * Normalizes stored images in the Worker with the same step every upload passes through.
 */
export class UprightJpegNormalizer implements UprightImages {
  /**
   * The image normalizer of the application.
   */
  static readonly layer = Layer.sync(ImageNormalizer, () => {
    return new UprightJpegNormalizer();
  });

  /**
   * Re-encodes an image as an upright JPEG 95 that keeps its ICC profile, under the shared codec permit.
   */
  normalize({ data, mime }: ImageBytes) {
    return Effect.map(normalizeImage(data, mime), Struct.get('data'));
  }
}
