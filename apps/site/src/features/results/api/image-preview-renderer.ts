import { ByteSize, Cause, Effect, ErrorReporter, Layer, Match, Number, Option, Struct } from 'effect';
import type { Image, ImageMetadata } from 'purejsimage/browser';

import { bufferedSource } from '#src/features/results/api/buffered-range-source.ts';
import { PREVIEW_MAX_HEIGHT, previewDecodeLimits } from '#src/features/results/api/preview-decode-limits.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import type { PreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { tileCrop } from '#src/features/results/model/tile-crop.ts';
import { CodecPermit, MAX_PERMIT_IO } from '#src/shared/api/image-codec-permit.ts';
import { type OpenedImage, openImage } from '#src/shared/api/opened-image.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { RangeImageSource } from '#src/shared/model/stored-asset.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * Originals up to this size are served unchanged when they fit and are no larger than the rendered preview.
 */
const MAX_PASSTHROUGH_BYTES = ByteSize.toNumberUnsafe(ByteSize.kibibytes(256));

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
 * The typed failure of a preview that could not get through the codec permit in time, with the server-only cause that
 * tells the two ways apart in the log: the wait for the permit ran out, or the read of the original under the permit
 * outlasted its bound. The message the user sees is the same.
 */
const previewBusy = (cause: string) => {
  return PreviewUnavailableError.make({
    cause,
    message: 'Preview unavailable right now. The original image can still be downloaded.',
  });
};

/**
 * The failure when the wait for the codec permit ran out.
 */
const permitWaitExpired = () => {
  return previewBusy('The wait for the codec permit ran out');
};

/**
 * The failure when the read of the original under the codec permit outlasted its bound.
 */
const originalReadExpired = () => {
  return previewBusy('The read of the original outlasted its bound under the codec permit');
};

/**
 * Opens a stored original through a buffered reader and reads its metadata and displayed size.
 */
const inspectOriginal = Effect.fnUntraced(function* (source: RangeImageSource) {
  const reader = yield* bufferedSource(source);

  return yield* openImage(
    reader,
    {
      limits: previewDecodeLimits(source.size),
    },
    previewUnavailable,
  );
});

/**
 * Crops tile previews to their 4:5 frame and reports the width left to scale from.
 */
const framePreview = (image: Image, size: Dimensions, spec: PreviewSpec) => {
  return Match.value(spec.view).pipe(
    Match.when('detail', () => {
      return {
        availableWidth: size.width,
        framed: image,
      };
    }),
    Match.when('tile', () => {
      const region = tileCrop(size);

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

  return spec.view !== 'tile' || size.height <= (spec.width * 5) / 4;
};

/**
 * Scales, frames and encodes an opened original into the preview.
 */
const encodedPreview = Effect.fnUntraced(function* ({ image, metadata, size }: OpenedImage, spec: PreviewSpec) {
  const { availableWidth, framed } = framePreview(image.autoOrient(), size, spec);

  const resized = framed.resize({
    fit: 'inside',
    height: PREVIEW_MAX_HEIGHT,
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

  return {
    data,
    mime,
  };
});

/**
 * Renders a preview of an original held in memory, serving it unchanged when it fits and is no larger than the preview.
 * It reads nothing from storage, so it is codec work only.
 */
const renderPreview = Effect.fnUntraced(function* (original: Uint8Array, spec: PreviewSpec) {
  const opened = yield* openImage(
    original,
    {
      limits: previewDecodeLimits(original.length),
    },
    previewUnavailable,
  );

  const preview = yield* encodedPreview(opened, spec);
  const isOriginalSmaller = original.length <= preview.data.length && original.length <= MAX_PASSTHROUGH_BYTES;

  if (fitsWithoutResize(opened.size, spec) && isOriginalSmaller) {
    return {
      data: original,
      mime: opened.metadata.mimeType,
    };
  }

  return preview;
});

/**
 * A preview to render: how to read the whole original, the spec and the check whether the preview is still missing.
 */
interface PreviewRequest {
  readonly isNeeded: Operation<boolean>;
  readonly original: Operation<Uint8Array>;
  readonly spec: PreviewSpec;
}

/**
 * Under the codec permit, asks whether the preview is still needed and reads the whole original if so, within
 * {@link MAX_PERMIT_IO}. Fails with the busy failure when storage is too slow, since the read holds the permit other
 * requests wait for.
 */
const readIfNeeded = Effect.fnUntraced(
  function* ({ isNeeded, original }: PreviewRequest) {
    if (!(yield* isNeeded)) {
      return Option.none<Uint8Array>();
    }

    const bytes = yield* original;

    return Option.some(bytes);
  },
  Effect.timeoutOrElse({
    duration: MAX_PERMIT_IO,
    orElse: () => {
      return Effect.fail(originalReadExpired());
    },
  }),
);

/**
 * Renders a preview of the original held in memory, uninterruptibly so codec memory is always released. A failed
 * decode or encode is the typed preview failure; a crash of the codec is reported as a defect first.
 */
const renderUninterruptibly = (original: Uint8Array, spec: PreviewSpec) => {
  return Effect.uninterruptible(renderPreview(original, spec)).pipe(Effect.catchDefect(reportedPreviewUnavailable));
};

/**
 * The work under the codec permit: the timed check and read, then the CPU-only render when the preview is needed.
 * The timeout sits outside the uninterruptible render, so it bounds only the I/O step.
 */
const renderUnderPermit = Effect.fnUntraced(function* (request: PreviewRequest) {
  const original = yield* readIfNeeded(request);

  if (Option.isNone(original)) {
    return Option.none<ImageBytes>();
  }

  const image = yield* renderUninterruptibly(original.value, request.spec);

  return Option.some(image);
});

/**
 * Renders a preview when `isNeeded` says so. The cache check and the read of the original run under the codec permit,
 * after the wait, so a request that waited renders nothing another request cached meanwhile and only the request
 * holding the permit buffers an original.
 */
const renderIfNeeded = (permit: CodecPermit['Service'], request: PreviewRequest) => {
  return renderUnderPermit(request).pipe(permit.withPermit(permitWaitExpired));
};

/**
 * Reads the displayed dimensions of an original under the codec permit, within {@link MAX_PERMIT_IO}: opening an image
 * and reading its metadata pulls read blocks of the original into memory, so concurrent inspections are as bounded as
 * renders. A result's dimensions are inspected once and cached, so the wait costs a request once.
 */
const inspectUnderPermit = (permit: CodecPermit['Service'], source: RangeImageSource) => {
  return Effect.map(inspectOriginal(source), Struct.get('size')).pipe(
    Effect.timeoutOrElse({
      duration: MAX_PERMIT_IO,
      orElse: () => {
        return Effect.fail(originalReadExpired());
      },
    }),
    permit.withPermit(permitWaitExpired),
  );
};

/**
 * Preview renderer that decodes images in the Worker with purejsimage.
 */
export class ImagePreviewRenderer implements PreviewRenderer {
  /**
   * The preview renderer on the application's codec permit.
   */
  static readonly layerNoDeps = Layer.effect(
    PreviewImages,
    CodecPermit.useSync((codecPermit) => {
      return new ImagePreviewRenderer(codecPermit);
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
   * Reads the displayed dimensions of an original under the shared codec permit. A wait or read that outlasts its bound
   * is the typed preview failure.
   */
  inspect(source: RangeImageSource) {
    return inspectUnderPermit(this.permit, source);
  }

  /**
   * Renders a preview unless `isNeeded` reports that it is no longer missing. Once it holds the shared codec permit it
   * checks `isNeeded` and reads the original within {@link MAX_PERMIT_IO}, then decodes and encodes uninterruptibly so
   * codec memory is always released. A failed decode or encode, and a read or wait that outlasts its bound, is the
   * typed preview failure; a failed read of storage fails with the storage adapter's own failure; a crash of the
   * foreign codec is reported as a defect before it becomes the typed failure too, so the original stays downloadable
   * without the bug going unseen.
   */
  render(original: Operation<Uint8Array>, spec: PreviewSpec, isNeeded: Operation<boolean>) {
    return renderIfNeeded(this.permit, {
      isNeeded,
      original,
      spec,
    });
  }
}
