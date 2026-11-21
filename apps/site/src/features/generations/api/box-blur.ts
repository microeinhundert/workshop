import { Array, Number } from 'effect';

import type { ScenePixels } from '#src/features/generations/api/scene-pixels.ts';
import type { FaceMaskRegion } from '#src/features/generations/model/face-mask-region.ts';

/**
 * Box blur passes; three passes of a box filter approach a Gaussian blur.
 */
const BLUR_PASSES = 3;

/**
 * One channel of a rectangular region as numbers, row after row.
 */
export interface Plane {
  readonly height: number;
  readonly samples: Float64Array;
  readonly width: number;
}

/**
 * The samples of one channel of the scene inside the region.
 */
const planeOf = (pixels: ScenePixels, region: FaceMaskRegion, channel: number): Plane => {
  const samples = Float64Array.from(
    Array.makeBy(region.width * region.height, (index) => {
      const row = region.y + Math.floor(index / region.width);
      const column = region.x + (index % region.width);

      return pixels.data[(row * pixels.width + column) * pixels.channels + channel] ?? 0;
    }),
  );

  return {
    height: region.height,
    samples,
    width: region.width,
  };
};

/**
 * Averages every sample of a line with its neighbors within the radius, through a running sum; the window shrinks at
 * the ends of the line instead of reaching past them.
 */
const blurLine = (line: Float64Array, radius: number) => {
  const sums = Array.scan(line, 0, (sum, sample) => {
    return sum + sample;
  });

  return Array.makeBy(line.length, (index) => {
    const from = Number.max(0, index - radius);
    const to = Number.min(line.length, index + radius + 1);

    return ((sums[to] ?? 0) - (sums[from] ?? 0)) / (to - from);
  });
};

/**
 * Blurs every row of a plane horizontally.
 */
const blurRows = (plane: Plane, radius: number): Plane => {
  const rows = Array.makeBy(plane.height, (row) => {
    return blurLine(plane.samples.subarray(row * plane.width, (row + 1) * plane.width), radius);
  });

  return {
    ...plane,
    samples: Float64Array.from(Array.flatten(rows)),
  };
};

/**
 * The plane mirrored along its diagonal, so its columns become rows.
 */
const transpose = (plane: Plane): Plane => {
  const samples = Float64Array.from(
    Array.makeBy(plane.samples.length, (index) => {
      return plane.samples[(index % plane.height) * plane.width + Math.floor(index / plane.height)] ?? 0;
    }),
  );

  return {
    height: plane.width,
    samples,
    width: plane.height,
  };
};

/**
 * One separable box blur pass: rows, then columns.
 */
const boxBlur = (plane: Plane, radius: number) => {
  return transpose(blurRows(transpose(blurRows(plane, radius)), radius));
};

/**
 * Every channel of the region blurred with three box passes at the region's radius.
 */
export const blurredPlanes = (pixels: ScenePixels, region: FaceMaskRegion): readonly Plane[] => {
  return Array.makeBy(pixels.channels, (channel) => {
    return Array.reduce(Array.range(1, BLUR_PASSES), planeOf(pixels, region, channel), (plane) => {
      return boxBlur(plane, region.radius);
    });
  });
};
