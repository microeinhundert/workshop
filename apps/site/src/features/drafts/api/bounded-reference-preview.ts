import { ByteSize, Effect, Layer, Number, Option } from 'effect';

import { MAX_IMAGE_PIXELS } from '#src/features/drafts/model/image-size-limits.ts';
import { type ReferencePreviewRenderer, ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { CodecPermit, MAX_PERMIT_IO } from '#src/shared/api/image-codec-permit.ts';
import { type OpenedImage, openImage } from '#src/shared/api/opened-image.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * JPEG quality of a reference preview.
 */
const PREVIEW_QUALITY = 80;

/**
 * Stored references up to this size are delivered unchanged when they already fit the preview.
 */
const MAX_PASSTHROUGH_BYTES = ByteSize.toNumberUnsafe(ByteSize.kibibytes(256));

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
 * A preview to render: how to read the whole original, the size bound and the check whether the preview is still
 * missing.
 */
interface PreviewRequest {
  readonly isNeeded: Operation<boolean>;
  readonly maxSide: number;
  readonly original: Operation<ImageBytes>;
}

/**
 * Under the codec permit, asks whether the preview is still needed and reads the original if so, within
 * {@link MAX_PERMIT_IO}: the read holds the permit other requests wait for.
 */
const readIfNeeded = Effect.fnUntraced(
  function* ({ isNeeded, original }: PreviewRequest) {
    if (!(yield* isNeeded)) {
      return Option.none<ImageBytes>();
    }

    const bytes = yield* original;

    return Option.some(bytes);
  },
  Effect.timeoutOrElse({
    duration: MAX_PERMIT_IO,
    orElse: () => {
      return Effect.fail(previewBusy());
    },
  }),
);

/**
 * The work under the codec permit: the timed check and read, then the uninterruptible render when the preview is
 * needed, so codec memory is always released.
 */
const renderUnderPermit = Effect.fnUntraced(function* (request: PreviewRequest) {
  const original = yield* readIfNeeded(request);

  if (Option.isNone(original)) {
    return Option.none<ImageBytes>();
  }

  const preview = yield* Effect.uninterruptible(renderPreview(original.value, request.maxSide));

  return Option.some(preview);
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
   * Renders the preview under the shared codec permit unless `isNeeded` reports, once the permit is held, that it is
   * no longer missing. The check and the read of the original run under the permit, so only the request holding it
   * buffers an original.
   */
  render(original: Operation<ImageBytes>, maxSide: number, isNeeded: Operation<boolean>) {
    return renderUnderPermit({
      isNeeded,
      maxSide,
      original,
    }).pipe(this.permit.withPermit(previewBusy));
  }
}
