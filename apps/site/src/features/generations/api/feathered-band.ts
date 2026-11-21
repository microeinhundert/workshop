import { Array, Bytes, Number, Option } from 'effect';

import type { Plane } from '#src/features/generations/api/box-blur.ts';
import type { ScenePixels } from '#src/features/generations/api/scene-pixels.ts';
import type { FaceMaskRegion } from '#src/features/generations/model/face-mask-region.ts';

/**
 * A scene with the blurred planes of its face region, ready to be blended back.
 */
export interface BlurredScene {
  readonly pixels: ScenePixels;
  readonly planes: readonly Plane[];
  readonly region: FaceMaskRegion;
}

/**
 * How much of the blur shows at a pixel of the region: fully inside, fading over the feather width towards the edge.
 */
const blurWeight = (region: FaceMaskRegion, column: number, row: number) => {
  const edgeDistance = Number.ReducerMin.combineAll([column, region.width - 1 - column, row, region.height - 1 - row]);

  return Number.min(1, (edgeDistance + 1) / (region.feather + 1));
};

/**
 * The blurred sample at a region position in one channel, or the original where the plane has none.
 */
const blurredSample = ({ planes, region }: BlurredScene, position: readonly [column: number, row: number, channel: number], original: number) => {
  const [column, row, channel] = position;

  return Option.match(Array.get(planes, channel), {
    onNone: () => {
      return original;
    },
    onSome: (plane) => {
      return plane.samples[row * region.width + column] ?? original;
    },
  });
};

/**
 * The samples of one region row: each a mix of the original and the blurred sample by the blur weight.
 */
const regionRow = (scene: BlurredScene, row: number) => {
  const { pixels, region } = scene;
  const rowStart = ((region.y + row) * pixels.width + region.x) * pixels.channels;

  return Uint8Array.from(
    Array.makeBy(region.width * pixels.channels, (index) => {
      const column = Math.floor(index / pixels.channels);
      const original = pixels.data[rowStart + index] ?? 0;
      const blurred = blurredSample(scene, [column, row, index % pixels.channels], original);

      return Math.round(original + (blurred - original) * blurWeight(region, column, row));
    }),
  );
};

/**
 * One full scene row inside the band: unchanged left and right of the region, feathered blur within it.
 */
const bandRow = (scene: BlurredScene, row: number) => {
  const { pixels, region } = scene;
  const rowBytes = pixels.width * pixels.channels;
  const rowStart = (region.y + row) * rowBytes;
  const regionStart = rowStart + region.x * pixels.channels;
  const regionEnd = regionStart + region.width * pixels.channels;

  return Bytes.concat([pixels.data.subarray(rowStart, regionStart), regionRow(scene, row), pixels.data.subarray(regionEnd, rowStart + rowBytes)]);
};

/**
 * The scene rows the region spans, with the blurred region feathered into them.
 */
export const featheredBand = (scene: BlurredScene) => {
  return Bytes.concat(
    Array.makeBy(scene.region.height, (row) => {
      return bandRow(scene, row);
    }),
  );
};
