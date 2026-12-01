import { Effect, Layer, Number } from 'effect';

import { MAX_IMAGE_PIXELS } from '#src/features/drafts/model/image-size-limits.ts';
import { type ReferencePreviewRenderer, ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { type OpenedImage, openImage } from '#src/shared/api/opened-image.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * JPEG quality of a reference preview.
 */
const PREVIEW_QUALITY = 80;

/**
 * Stored references up to this size are delivered unchanged when they already fit the preview.
 */
const MAX_PASSTHROUGH_BYTES = 256 * 1024;

/**
 * Decoding limits of a stored reference, which the upload limits already bound.
 */
const LIMITS = {
  maxFrames: 1,
  maxPixels: MAX_IMAGE_PIXELS,
};

/**
 * The typed failure for a reference that cannot be decoded or encoded.
 */
const previewUnavailable = (cause: unknown) => {
  return PreviewUnavailableError.make({
    cause,
    message: 'A saved reference could not be prepared for viewing. Read the draft again; do not ask for the photo again.',
  });
};

/**
 * The failure of a preview that waited too long for the codec work of other requests.
 */
const previewBusy = () => {
  return PreviewUnavailableError.make({
    message: 'Studio is busy preparing other images. Read the draft again in a moment.',
  });
};

/**
 * The width that brings the longer side of an image down to the preview bound.
 */
const boundedWidth = ({ height, width }: Dimensions, maxSide: number) => {
  if (width >= height) {
    return maxSide;
  }

  return Number.round((maxSide * width) / height, 0);
};

/**
 * Whether a stored reference is already as small as its preview would be.
 */
const fitsUnchanged = ({ height, width }: Dimensions, { data }: ImageBytes, maxSide: number) => {
  return Number.max(width, height) <= maxSide && data.length <= MAX_PASSTHROUGH_BYTES;
};

/**
 * The image's pipeline with its EXIF orientation applied, keeping the ICC profile the source embeds when its codec can
 * preserve one, so the preview shows the colors of the stored reference.
 */
const uprightPipeline = ({ image, keepsMetadata }: OpenedImage) => {
  const upright = image.autoOrient();

  if (!keepsMetadata) {
    return upright;
  }

  return upright.keepIcc();
};

/**
 * Encodes an opened reference scaled down to the preview bound as a JPEG on white.
 */
const encodeBounded = (opened: OpenedImage, maxSide: number) => {
  const encoded = uprightPipeline(opened)
    .resize({
      kernel: 'lanczos3',
      width: boundedWidth(opened.size, maxSide),
      withoutEnlargement: true,
    })
    .jpeg({
      background: '#ffffff',
      quality: PREVIEW_QUALITY,
    });

  return Effect.tryPromise({
    catch: previewUnavailable,
    try: (signal) => {
      return encoded.toBuffer({
        signal,
      });
    },
  });
};

/**
 * Renders the preview of a stored reference, or returns the reference unchanged when it already fits.
 */
const renderPreview = Effect.fnUntraced(function* (stored: ImageBytes, maxSide: number) {
  const opened = yield* openImage(
    stored.data,
    {
      limits: LIMITS,
    },
    previewUnavailable,
  );

  if (fitsUnchanged(opened.size, stored, maxSide)) {
    return stored;
  }

  return {
    data: yield* encodeBounded(opened, maxSide),
    mime: 'image/jpeg',
  };
});

/**
 * Reference preview renderer that scales images in the Worker with purejsimage.
 */
export class BoundedReferencePreview implements ReferencePreviewRenderer {
  /**
   * The reference preview renderer on the application's codec permit.
   */
  static readonly layerNoDeps = Layer.effect(
    ReferencePreviews,
    CodecPermit.useSync((codecPermit) => {
      return new BoundedReferencePreview(codecPermit);
    }),
  );

  readonly permit: CodecPermit['Service'];

  /**
   * Runs its codec work under the given codec permit, which the application shares across requests.
   */
  constructor(permit: CodecPermit['Service']) {
    this.permit = permit;
  }

  /**
   * Renders the preview under the shared codec permit; rendering is uninterruptible so codec memory is always
   * released.
   */
  render(image: ImageBytes, maxSide: number) {
    return Effect.uninterruptible(renderPreview(image, maxSide)).pipe(this.permit.withPermit(previewBusy));
  }
}
