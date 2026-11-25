import { Context } from 'effect';

import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that renders the preview of a stored reference an agent looks at: the whole image, scaled down to a bounded
 * size, so reading a draft never delivers the stored originals.
 */
export interface ReferencePreviewRenderer {
  readonly render: (image: ImageBytes) => Operation<ImageBytes>;
}

/**
 * The reference preview service the reading of a draft depends on.
 */
export class ReferencePreviews extends Context.Service<ReferencePreviews, ReferencePreviewRenderer>()('@studio/site/features/drafts/model/reference-preview/ReferencePreviews') {}
