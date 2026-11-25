import { Array, Cause, Effect, ErrorReporter, Number, Option, pipe, Record } from 'effect';

import type { BoundingBox } from '#src/features/drafts/model/bounding-box.ts';
import { requireReferenceBudget } from '#src/features/drafts/model/reference-budget.ts';
import type { ReplacementLayout, SceneFace } from '#src/features/drafts/model/replacement-layout.ts';
import type { GenerationImages } from '#src/features/generations/model/image-generator.ts';
import type { SceneFaceMask } from '#src/features/generations/model/scene-face-mask.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { assetOfBytes } from '#src/shared/model/stored-asset.ts';

/**
 * What became of the scene face, as the submission span records it.
 */
type SceneFaceMaskOutcome = 'applied' | 'failed' | 'skipped';

/**
 * The images and prompt a submission sends once the scene face was handled.
 */
interface MaskedSubmission {
  readonly images: GenerationImages;
  readonly prompt: string;
}

/**
 * The scene as sent and whether its face is blurred.
 */
interface MaskedScene {
  readonly images: GenerationImages;
  readonly sceneFace: SceneFace;
}

/**
 * Records what became of the scene face on the submission span and on the `scene_face_mask` log line.
 */
const recordOutcome = (outcome: SceneFaceMaskOutcome) => {
  return Effect.andThen(
    Effect.annotateCurrentSpan('sceneFaceMask', outcome),
    Effect.logInfo('scene_face_mask').pipe(
      Effect.annotateLogs({
        outcome,
      }),
    ),
  );
};

/**
 * The combined size of the reference images as the provider is sent them.
 */
const sentSize = (images: GenerationImages) => {
  return pipe(
    images,
    Record.values,
    Array.map(({ asset }) => {
      return asset.size;
    }),
    Number.sumAll,
  );
};

/**
 * Blurs the face in the scene; a failure or crash leaves the scene unblurred, is logged and is recorded, so the blur never
 * blocks the paid submission.
 */
const blurSceneFace = Effect.fnUntraced(function* (faceMask: SceneFaceMask['Service'], images: GenerationImages, faceBox: BoundingBox) {
  const scene = yield* Effect.fromOption(Record.get(images, 'scene'));
  const sceneBytes = yield* scene.asset.readBytes;
  const blurred = yield* faceMask.blur(sceneBytes, faceBox);
  yield* recordOutcome('applied');

  const masked: MaskedScene = {
    images: Record.set(images, 'scene', {
      ...scene,
      asset: assetOfBytes(blurred, 'image/jpeg'),
      size: blurred.length,
    }),
    sceneFace: 'blurred',
  };

  return masked;
});

/**
 * The scene as stored, after a blur failed or crashed: the failure is logged by its kind (its tag, or `Defect`) and
 * recorded.
 */
const unblurredAfterFailure = Effect.fnUntraced(function* (images: GenerationImages, failure: string) {
  yield* Effect.logWarning('scene_face_mask_failed').pipe(
    Effect.annotateLogs({
      failure,
    }),
  );

  yield* recordOutcome('failed');

  const unmasked: MaskedScene = {
    images,
    sceneFace: 'visible',
  };

  return unmasked;
});

/**
 * Blurs the replaced person's face in the scene when the layout records where it is, and otherwise sends the scene as
 * stored.
 */
const maskScene = Effect.fnUntraced(function* (faceMask: SceneFaceMask['Service'], images: GenerationImages, faceBox: Option.Option<BoundingBox>) {
  if (Option.isNone(faceBox)) {
    yield* recordOutcome('skipped');

    const unmasked: MaskedScene = {
      images,
      sceneFace: 'visible',
    };

    return unmasked;
  }

  return yield* blurSceneFace(faceMask, images, faceBox.value).pipe(
    Effect.catch((error) => {
      return unblurredAfterFailure(images, error._tag);
    }),
    Effect.catchDefect((defect) => {
      return Effect.andThen(ErrorReporter.report(Cause.die(defect)), unblurredAfterFailure(images, 'Defect'));
    }),
  );
});

/**
 * Prepares what a paid submission sends: the scene with the replaced face blurred when the layout records it, the
 * other images unchanged, the prompt that matches the scene and the combined budget checked on the bytes sent.
 */
export const maskedSubmission = Effect.fn('Generations.maskedSubmission')(function* (faceMask: SceneFaceMask['Service'], images: GenerationImages, layout: ReplacementLayout) {
  const { images: sent, sceneFace } = yield* maskScene(faceMask, images, layout.faceBox);

  yield* domain(() => {
    return requireReferenceBudget(sentSize(sent));
  });

  const submission: MaskedSubmission = {
    images: sent,
    prompt: layout.toPrompt(sceneFace),
  };

  return submission;
});
