import { Context } from 'effect';

import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';

/**
 * Longest side of a reference preview, in pixels: enough to judge identity, clothing and placement and to measure
 * boxes on the 0–1000 grid, at a fraction of the bytes of a stored original.
 */
export const MAX_PREVIEW_SIDE = 1280;

/**
 * The key a reference's preview is cached under beside its image, so a draft read again renders nothing.
 */
export const REFERENCE_PREVIEW_KEY = PreviewKeySchema.make(`${PREVIEW_VERSION}/agent-${MAX_PREVIEW_SIDE}`);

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
