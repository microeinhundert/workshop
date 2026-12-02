import { Cause, Effect, ErrorReporter, Layer } from 'effect';

import type { BoundingBox } from '#src/features/drafts/model/bounding-box.ts';
import { blurredPlanes } from '#src/features/generations/api/box-blur.ts';
import { featheredBand } from '#src/features/generations/api/feathered-band.ts';
import { decodeScene, encodeScene } from '#src/features/generations/api/scene-pixels.ts';
import { faceMaskRegion } from '#src/features/generations/model/face-mask-region.ts';
import { SceneFaceMask, type SceneFaceMasking } from '#src/features/generations/model/scene-face-mask.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * The typed failure for any decode, blur or encode problem; the caller then sends the scene unblurred.
 */
const maskFailed = (cause?: unknown) => {
  return OperationError.make({
    cause,
    message: 'Could not blur the replaced face in the scene',
  });
};

/**
 * Reports a crash of the foreign codec or the blur to the application's error reporters and fails with the typed
 * mask failure.
 */
const reportedMaskFailure = (cause: unknown) => {
  return Effect.andThen(ErrorReporter.report(Cause.die(cause)), Effect.fail(maskFailed(cause)));
};

/**
 * Decodes the scene, blurs the padded face region with a feathered edge and re-encodes the scene with its ICC
 * profile: the rows above and below the face are written unchanged.
 */
const blurScene = Effect.fnUntraced(function* (scene: Uint8Array, faceBox: BoundingBox) {
  const decoded = yield* decodeScene(scene, maskFailed);
  const { pixels } = decoded;
  const region = faceMaskRegion(faceBox, pixels);
  const rowBytes = pixels.width * pixels.channels;

  const band = featheredBand({
    pixels,
    planes: blurredPlanes(pixels, region),
    region,
  });

  return yield* encodeScene(
    decoded,
    [
      {
        data: pixels.data.subarray(0, region.y * rowBytes),
        y: 0,
      },
      {
        data: band,
        y: region.y,
      },
      {
        data: pixels.data.subarray((region.y + region.height) * rowBytes),
        y: region.y + region.height,
      },
    ],
    maskFailed,
  );
});

/**
 * Blurs the replaced person's face in the normalized scene in the Worker with purejsimage.
 */
export class SceneFaceBlur implements SceneFaceMasking {
  /**
   * The scene face mask on the application's codec permit.
   */
  static readonly layerNoDeps = Layer.effect(
    SceneFaceMask,
    CodecPermit.useSync((codecPermit) => {
      return new SceneFaceBlur(codecPermit);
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
   * Blurs the face under the shared codec permit; the work is uninterruptible so the permit is never released while
   * a bitmap is still in memory. A crash is reported as a defect before it becomes the typed failure, so the caller
   * can still send the scene unblurred.
   */
  blur(scene: Uint8Array, faceBox: BoundingBox) {
    const blurred = blurScene(scene, faceBox).pipe(Effect.catchDefect(reportedMaskFailure));

    return Effect.uninterruptible(blurred).pipe(this.permit.withPermit(maskFailed));
  }
}
