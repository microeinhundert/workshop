import { Effect, Layer, Struct } from 'effect';

import { normalizeImage } from '#src/features/drafts/api/upload-normalization.ts';
import { ImageNormalizer, type UprightImages } from '#src/features/drafts/model/image-normalizer.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';

/**
 * Normalizes stored images in the Worker with the same step every upload passes through.
 */
export class UprightJpegNormalizer implements UprightImages {
  /**
   * The image normalizer on the application's codec permit.
   */
  static readonly layerNoDeps = Layer.effect(
    ImageNormalizer,
    CodecPermit.useSync((codecPermit) => {
      return new UprightJpegNormalizer(codecPermit);
    }),
  );

  readonly permit: CodecPermit['Service'];

  /**
   * Normalizes under the given codec permit, which the application shares across requests.
   */
  constructor(permit: CodecPermit['Service']) {
    this.permit = permit;
  }

  /**
   * Re-encodes an image as an upright JPEG 95 that keeps its ICC profile, under the shared codec permit.
   */
  normalize({ data }: ImageBytes) {
    return Effect.map(normalizeImage(data, this.permit), Struct.get('data'));
  }
}
