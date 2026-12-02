import { Context } from 'effect';

import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that turns a stored image of any accepted format into the upright JPEG the provider is sent.
 */
export interface UprightImages {
  readonly normalize: (image: ImageBytes) => Operation<Uint8Array>;
}

/**
 * The image normalization service the submission of stored references depends on.
 */
export class ImageNormalizer extends Context.Service<ImageNormalizer, UprightImages>()('@microeinhundert/studio-site/features/drafts/model/image-normalizer/ImageNormalizer') {}
