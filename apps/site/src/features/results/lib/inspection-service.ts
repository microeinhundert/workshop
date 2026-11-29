import { Context, Effect, Layer, Predicate, Schema } from 'effect';

import { StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { PreviewService } from '#src/features/results/lib/preview-service.ts';
import { InspectionImageSchema, type InspectionRequestSchema, MAX_INSPECTION_BYTES } from '#src/features/results/model/inspection-image.ts';
import { DETAIL_PREVIEW_WIDTH, PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * Validates in-memory image bytes once at the inspection boundary.
 */
const decodeInspectionImage = Schema.decodeUnknownEffect(Schema.toType(InspectionImageSchema));

/**
 * Rejects an inspection preview that cannot safely be delivered in one tool response.
 */
const unavailable = (cause?: unknown) => {
  return PreviewUnavailableError.make({
    cause,
    message: 'Inspection preview unavailable. Use the private result page; do not upload the image again or generate a replacement.',
  });
};

/**
 * Releases the opened preview stream after delivery, rejection or interruption.
 */
const releasePreview = (asset: StoredAsset) => {
  if (Predicate.isUint8Array(asset.body)) {
    return Effect.void;
  }

  const body = asset.body;

  return Effect.tryPromise({
    catch: unavailable,
    try: () => {
      return body.cancel();
    },
  }).pipe(Effect.ignore);
};

/**
 * Reads at most the permitted preview size; metadata is checked before allocating its bytes.
 */
const inspectionBytes = Effect.fnUntraced(function* (asset: StoredAsset) {
  if (asset.size > MAX_INSPECTION_BYTES) {
    return yield* unavailable();
  }

  const data = yield* asset.readBytes;

  if (data.length > MAX_INSPECTION_BYTES) {
    return yield* unavailable();
  }

  return data;
});

/**
 * Reads preview bytes and retains the MIME reported by storage.
 */
const readPreview = Effect.fnUntraced(function* (asset: StoredAsset) {
  const data = yield* inspectionBytes(asset);

  return {
    data,
    mime: asset.mime,
  };
});

/**
 * Builds private image inspection on the ready-result guard and the shared, uncropped detail renderer.
 */
const make = Effect.gen(function* () {
  const storedResult = yield* StoredResult;
  const preview = yield* PreviewService;

  /**
   * Retrieves a ready generation's pixels and checks visibility again before returning.
   */
  const inspectImage = Effect.fn('Inspection.inspectImage')(function* (request: typeof InspectionRequestSchema.Type) {
    yield* storedResult.ready(request);
    const previewWidth = request.width ?? DETAIL_PREVIEW_WIDTH;

    const previewImage = yield* Effect.acquireUseRelease(
      preview.image(request, {
        version: PREVIEW_VERSION,
        view: 'detail',
        width: previewWidth,
      }),
      readPreview,
      releasePreview,
    );

    yield* storedResult.ready(request);

    return yield* decodeInspectionImage({
      ...request,
      ...previewImage,
      previewWidth,
      size: previewImage.data.length,
    }).pipe(Effect.mapError(unavailable));
  });

  return {
    inspectImage,
  };
});

/**
 * Returns bounded image pixels only for the signed-in user's ready, visible generations.
 */
export class InspectionService extends Context.Service<InspectionService>()('@studio/site/features/results/lib/inspection-service/InspectionService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
