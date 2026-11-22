import { Number, Tuple } from 'effect';

import { type BoundingBox, GRID_SIZE } from '#src/features/drafts/model/bounding-box.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * Padding added on each side of the measured face box, as a share of the box's width or height, so the blur also
 * covers the jaw, ears and hairline the tight box leaves out.
 */
export const FACE_PADDING_RATIO = 0.125;

/**
 * Blur radius as a share of the padded box's shorter side; three box passes at this radius leave no facial detail at
 * any face size.
 */
export const BLUR_RADIUS_RATIO = 0.25;

/**
 * Width in pixels over which the blurred region fades into the scene, so no hard rectangle edge shows.
 */
export const FEATHER_WIDTH = 6;

/**
 * The pixel rectangle to blur in a scene, with the blur radius and feather width that fit its size.
 */
export interface FaceMaskRegion {
  readonly feather: number;
  readonly height: number;
  readonly radius: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

/**
 * Maps a grid coordinate onto a pixel position along a side of the given length.
 */
const toPixels = (coordinate: number, length: number) => {
  return Math.round((coordinate * length) / GRID_SIZE);
};

/**
 * The span from `start` to `end` widened by the padding ratio on both ends and kept inside `[0, length]`.
 */
const paddedSpan = (start: number, end: number, length: number) => {
  const padding = Math.round((end - start) * FACE_PADDING_RATIO);

  const from = Number.clamp(start - padding, {
    maximum: length,
    minimum: 0,
  });

  const to = Number.clamp(end + padding, {
    maximum: length,
    minimum: 0,
  });

  return Tuple.make(from, to - from);
};

/**
 * The padded pixel region of a face box measured on the scene's grid, with a blur radius that scales with the face
 * and a feather no wider than a quarter of the region.
 */
export const faceMaskRegion = ([top, left, bottom, right]: BoundingBox, { height, width }: Dimensions): FaceMaskRegion => {
  const [x, regionWidth] = paddedSpan(toPixels(left, width), toPixels(right, width), width);
  const [y, regionHeight] = paddedSpan(toPixels(top, height), toPixels(bottom, height), height);
  const shorterSide = Number.min(regionWidth, regionHeight);

  return {
    feather: Number.min(FEATHER_WIDTH, Math.floor(shorterSide / 4)),
    height: regionHeight,
    radius: Number.max(1, Math.round(shorterSide * BLUR_RADIUS_RATIO)),
    width: regionWidth,
    x,
    y,
  };
};
