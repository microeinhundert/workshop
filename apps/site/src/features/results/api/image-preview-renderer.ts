import { Cause, Effect, ErrorReporter, Layer, Match, Number, Option, Struct } from 'effect';
import type { Image, ImageMetadata } from 'purejsimage/browser';

import { MAX_RESULT_BYTES } from '#src/features/generations/api/bfl-result-download-limit.ts';
import { bufferedSource } from '#src/features/results/api/buffered-range-source.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import type { PreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { withCodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { openImage } from '#src/shared/api/opened-image.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { RangeImageSource } from '#src/shared/model/stored-asset.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * Decoding limits that keep a hostile or oversized original from exhausting Worker memory.
 */
const LIMITS = {
  maxDecodedBytes: 96 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 8192,
  maxInputBytes: MAX_RESULT_BYTES,
  maxPixels: 20_000_000,
  maxWidth: 8192,
};

/**
 * Originals up to this size are served unchanged when they fit and are no larger than the rendered preview.
 */
const MAX_PASSTHROUGH_BYTES = 256 * 1024;

/**
 * The typed failure for any decode or encode problem; the original stays downloadable.
 */
const previewUnavailable = (cause: unknown) => {
  return PreviewUnavailableError.make({
    cause,
    message: 'Preview unavailable. The original image can still be downloaded.',
  });
};

/**
 * Reports a codec crash to the application's error reporters and fails with the typed preview failure.
 */
const reportedPreviewUnavailable = (cause: unknown) => {
  return Effect.andThen(ErrorReporter.report(Cause.die(cause)), Effect.fail(previewUnavailable(cause)));
};

/**
 * The failure of a preview that waited too long for the codec work of other requests.
 */
const previewBusy = () => {
  return PreviewUnavailableError.make({
    message: 'Preview unavailable right now. The original image can still be downloaded.',
  });
};

/**
 * Opens a stored original through a buffered reader and reads its metadata and displayed size.
 */
const openOriginal = Effect.fnUntraced(function* (source: RangeImageSource) {
  const reader = yield* bufferedSource(source);

  return yield* openImage(
    reader,
    {
      limits: LIMITS,
    },
    previewUnavailable,
  );
});

/**
 * The centered 4:5 region gallery previews are cropped to.
 */
const galleryCrop = (size: Dimensions) => {
  const width = Number.min(size.width, Math.floor((size.height * 4) / 5));
  const height = Number.min(size.height, Math.floor((width * 5) / 4));

  return {
    height,
    width,
    x: Math.floor((size.width - width) / 2),
    y: Math.floor((size.height - height) / 2),
  };
};

/**
 * Crops gallery previews to their 4:5 frame and reports the width left to scale from.
 */
const framePreview = (image: Image, size: Dimensions, spec: PreviewSpec) => {
  return Match.value(spec.view).pipe(
    Match.when('detail', () => {
      return {
        availableWidth: size.width,
        framed: image,
      };
    }),
    Match.when('gallery', () => {
      const region = galleryCrop(size);

      return {
        availableWidth: region.width,
        framed: image.crop(region),
      };
    }),
    Match.exhaustive,
  );
};

/**
 * Encodes images with transparency as PNG and everything else as JPEG on white.
 */
const encodePreview = (image: Image, metadata: ImageMetadata, spec: PreviewSpec) => {
  if (metadata.hasAlpha) {
    return {
      encoded: image.png(),
      mime: 'image/png',
    };
  }

  return {
    encoded: image.jpeg({
      background: '#ffffff',
      quality: spec.quality,
    }),
    mime: 'image/jpeg',
  };
};

/**
 * Whether the original already fits the requested preview without scaling or cropping.
 */
const fitsWithoutResize = (size: Dimensions, spec: PreviewSpec) => {
  if (size.width > spec.width) {
    return false;
  }

  return spec.view !== 'gallery' || size.height <= (spec.width * 5) / 4;
};

/**
 * Renders a preview, serving a small original unchanged when that is no larger than the preview.
 */
const renderPreview = Effect.fnUntraced(function* (source: RangeImageSource, spec: PreviewSpec) {
  const { image, metadata, size } = yield* openOriginal(source);
  const { availableWidth, framed } = framePreview(image.autoOrient(), size, spec);

  const resized = framed.resize({
    kernel: 'lanczos3',
    width: Number.min(spec.width, availableWidth),
    withoutEnlargement: true,
  });

  const { encoded, mime } = encodePreview(resized, metadata, spec);

  const data = yield* Effect.tryPromise({
    catch: previewUnavailable,
    try: () => {
      return encoded.toBuffer();
    },
  });

  const isOriginalSmaller = source.size <= data.length && source.size <= MAX_PASSTHROUGH_BYTES;

  if (fitsWithoutResize(size, spec) && isOriginalSmaller) {
    return {
      data: yield* source.read(0, source.size),
      mime: metadata.mimeType,
    };
  }

  return {
    data,
    mime,
  };
});

/**
 * Renders a preview when `isNeeded` says so, failing with the typed preview failure when the render fails or crashes.
 */
const renderIfNeeded = Effect.fnUntraced(function* (source: RangeImageSource, spec: PreviewSpec, isNeeded: Operation<boolean>) {
  if (!(yield* isNeeded)) {
    return Option.none<ImageBytes>();
  }

  const image = yield* renderPreview(source, spec).pipe(Effect.mapError(previewUnavailable), Effect.catchDefect(reportedPreviewUnavailable));

  return Option.some(image);
});

/**
 * Preview renderer that decodes images in the Worker with purejsimage.
 */
export class ImagePreviewRenderer implements PreviewRenderer {
  /**
   * The preview renderer of the application.
   */
  static readonly layer = Layer.sync(PreviewImages, () => {
    return new ImagePreviewRenderer();
  });

  /**
   * Reads the displayed dimensions of an original.
   */
  inspect(source: RangeImageSource) {
    return Effect.map(openOriginal(source), Struct.get('size'));
  }

  /**
   * Renders a preview under the shared codec permit, unless `isNeeded` reports under it that the preview is no longer
   * missing; rendering is uninterruptible so codec memory is always released. A failed read or encode becomes the typed
   * preview failure; a crash of the foreign codec is reported as a defect before it becomes that failure too, so the
   * original stays downloadable without the bug going unseen.
   */
  render(source: RangeImageSource, spec: PreviewSpec, isNeeded: Operation<boolean>) {
    const rendered = renderIfNeeded(source, spec, isNeeded);

    return Effect.uninterruptible(rendered).pipe(withCodecPermit(previewBusy));
  }
}
