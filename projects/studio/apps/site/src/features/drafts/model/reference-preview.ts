import { Context, type Option, Predicate } from 'effect';

import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import { type PreviewKey, PreviewKeySchema } from '#src/shared/model/preview-key.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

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
 * Longest side of the thumbnail a draft card shows in the chat, in pixels: sharp at the card's width on a dense screen,
 * and small enough that two of them travel in one tool result.
 */
export const MAX_THUMBNAIL_SIDE = 640;

/**
 * The failure of a stored reference that cannot be prepared for viewing, with the cause that stopped it when there is
 * one.
 */
export const previewUnavailable = (cause?: unknown) => {
  const message = 'A saved reference could not be prepared for viewing. Read the draft again; do not ask for the photo again.';

  if (Predicate.isUndefined(cause)) {
    return PreviewUnavailableError.make({
      message,
    });
  }

  return PreviewUnavailableError.make({
    cause,
    message,
  });
};

/**
 * A bounded rendition of a stored reference: the longest side it is scaled down to and the key it is cached under
 * beside its image.
 */
export interface PreviewSize {
  readonly key: PreviewKey;
  readonly maxSide: number;
}

/**
 * The preview an agent looks at when it reads a draft.
 */
export const AGENT_PREVIEW: PreviewSize = {
  key: REFERENCE_PREVIEW_KEY,
  maxSide: MAX_PREVIEW_SIDE,
};

/**
 * The thumbnail the draft card shows in the chat.
 */
export const CARD_THUMBNAIL: PreviewSize = {
  key: PreviewKeySchema.make(`${PREVIEW_VERSION}/card-${MAX_THUMBNAIL_SIDE}`),
  maxSide: MAX_THUMBNAIL_SIDE,
};

/**
 * Port that renders a bounded preview of a stored reference: the whole image, scaled down so its longest side is at
 * most `maxSide`, so reading a draft never delivers the stored originals. The renderer runs `isNeeded` and reads the
 * original only once it holds the codec permit, so a request that waited renders nothing another request cached
 * meanwhile, and answers none then. A caller that already holds the bytes (the snapshot preview service) passes them as
 * a succeeded `original` and an `isNeeded` of true, so the guarantee about buffering holds only for callers that read
 * lazily.
 */
export interface ReferencePreviewRenderer {
  readonly render: (original: Operation<ImageBytes>, maxSide: number, isNeeded: Operation<boolean>) => Operation<Option.Option<ImageBytes>>;
}

/**
 * The reference preview service the reading of a draft depends on.
 */
export class ReferencePreviews extends Context.Service<ReferencePreviews, ReferencePreviewRenderer>()('@microeinhundert/studio-site/features/drafts/model/reference-preview/ReferencePreviews') {}
