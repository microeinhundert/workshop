import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { iccProfile } from '@microeinhundert/test-kit/features/images/lib/icc-profiles.ts';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Array, Effect, Number, Schema } from 'effect';

import type { BoundingBox } from '#src/features/drafts/model/bounding-box.ts';
import { SceneFaceBlur } from '#src/features/generations/api/scene-face-blur.ts';
import { type FaceMaskRegion, faceMaskRegion, FEATHER_WIDTH } from '#src/features/generations/model/face-mask-region.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { type DecodedPixels, firstSampleAt, iccProfileOf, pixelsOf, storedFormOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';

/**
 * Whether a failure is the unclassified operation failure.
 */
const isOperationError = Schema.is(OperationError);

/**
 * A face box in the middle of the scene.
 */
const FACE_BOX: BoundingBox = [300, 400, 600, 600];

/**
 * The size of the noisy test scene.
 */
const SCENE_SIZE = {
  height: 400,
  width: 600,
};

/**
 * A scene face blur on a fresh codec permit.
 */
const faceBlur = Effect.map(CodecPermit.make, (permit) => {
  return new SceneFaceBlur(permit);
});

/**
 * The ICC profile a noisy test scene is tagged with, if any.
 */
interface SceneProfile {
  readonly icc?: Uint8Array;
}

/**
 * Blurs a normalized scene of RGB noise, optionally tagged with an ICC profile, and decodes both versions.
 */
const blurNoisyScene = Effect.fnUntraced(function* (faceBox: BoundingBox, profile: SceneProfile = {}) {
  const scene = yield* storedFormOf(
    png({
      ...SCENE_SIZE,
      ...profile,
      noise: true,
    }),
  );

  const blur = yield* faceBlur;
  const blurred = yield* blur.blur(scene, faceBox);

  return {
    blurred,
    original: yield* pixelsOf(scene),
    result: yield* pixelsOf(blurred),
  };
});

/**
 * The mean absolute difference between horizontally neighboring samples over the given rows and columns: high for
 * noise, low once it is blurred.
 */
const roughness = (pixels: DecodedPixels, columns: readonly number[], rows: readonly number[]) => {
  const differences = Array.flatMap(rows, (row) => {
    return Array.map(columns, (column) => {
      const left = firstSampleAt(pixels, column, row);
      const right = firstSampleAt(pixels, column + 1, row);

      return Math.abs(left - right);
    });
  });

  return Number.sumAll(differences) / differences.length;
};

/**
 * The mean absolute difference between two images over the given rows and columns.
 */
const meanDifference = (first: DecodedPixels, second: DecodedPixels, area: { readonly columns: readonly number[]; readonly rows: readonly number[] }) => {
  const differences = Array.flatMap(area.rows, (row) => {
    return Array.map(area.columns, (column) => {
      const before = firstSampleAt(first, column, row);
      const after = firstSampleAt(second, column, row);

      return Math.abs(before - after);
    });
  });

  return Number.sumAll(differences) / differences.length;
};

/**
 * The columns and rows of the inner half of a region, away from its feathered edge.
 */
const coreOf = (region: FaceMaskRegion) => {
  return {
    columns: Array.range(region.x + Math.floor(region.width / 4), region.x + Math.floor((region.width * 3) / 4)),
    rows: Array.range(region.y + Math.floor(region.height / 4), region.y + Math.floor((region.height * 3) / 4)),
  };
};

describe(
  'Scene face blur',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect.each<{
      readonly faceBox: BoundingBox;
      readonly name: string;
    }>([
      {
        faceBox: [450, 470, 550, 530],
        name: 'a small face',
      },
      {
        faceBox: FACE_BOX,
        name: 'a medium face',
      },
      {
        faceBox: [100, 250, 900, 750],
        name: 'a large face',
      },
    ])('obscures every detail of $name', ({ faceBox }) => {
      return Effect.gen(function* () {
        const { original, result } = yield* blurNoisyScene(faceBox);
        const { columns, rows } = coreOf(faceMaskRegion(faceBox, SCENE_SIZE));

        assert.isAbove(roughness(original, columns, rows), 40);
        assert.isBelow(roughness(result, columns, rows), 8);
      });
    });

    it.effect('leaves the scene outside the padded face box as it was, within JPEG tolerance', () => {
      return Effect.gen(function* () {
        const { original, result } = yield* blurNoisyScene(FACE_BOX);

        const difference = meanDifference(original, result, {
          columns: Array.range(0, 99),
          rows: Array.range(0, 59),
        });

        // Pure noise is the hardest content for a JPEG re-encode; 8 of 255 is still far below the blur's change.
        assert.isBelow(difference, 8);
      });
    });

    it.effect('fades the blur in over a feathered edge instead of a hard rectangle', () => {
      return Effect.gen(function* () {
        const { original, result } = yield* blurNoisyScene(FACE_BOX);
        const region = faceMaskRegion(FACE_BOX, SCENE_SIZE);
        const rows = Array.range(region.y + FEATHER_WIDTH * 2, region.y + region.height - FEATHER_WIDTH * 2);

        const atEdge = meanDifference(original, result, {
          columns: [region.x],
          rows,
        });

        const insideFeather = meanDifference(original, result, {
          columns: [region.x + FEATHER_WIDTH],
          rows,
        });

        assert.isBelow(atEdge, insideFeather / 2);
      });
    });

    it.effect('keeps the scene’s ICC profile', () => {
      return Effect.gen(function* () {
        const profile = iccProfile({
          gamma: 1.8,
        });

        const { blurred } = yield* blurNoisyScene(FACE_BOX, {
          icc: profile,
        });

        const kept = yield* iccProfileOf(blurred);

        assertSome(kept, profile);
      });
    });

    it.effect('fails with a typed failure for bytes that are no image', () => {
      return Effect.gen(function* () {
        const blur = yield* faceBlur;
        const failure = yield* Effect.flip(blur.blur(Uint8Array.of(1, 2, 3), FACE_BOX));

        assert.isTrue(isOperationError(failure));
      });
    });
  },
);
