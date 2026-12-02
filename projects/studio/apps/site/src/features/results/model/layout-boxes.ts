import { type BoundingBox, GRID_SIZE } from '#src/features/drafts/model/bounding-box.ts';
import type { LayoutElementId } from '#src/features/drafts/model/layout-element-id.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * Where a layout box sits in a frame drawn in the image's own pixels: its top-left corner and its size.
 */
export interface BoxRect {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

/**
 * Places a box of the layout grid in a frame of the image's dimensions, so it shows where it lands in the image.
 */
export const boxRect = ([top, left, bottom, right]: BoundingBox, { height, width }: Dimensions): BoxRect => {
  return {
    height: ((bottom - top) / GRID_SIZE) * height,
    width: ((right - left) / GRID_SIZE) * width,
    x: (left / GRID_SIZE) * width,
    y: (top / GRID_SIZE) * height,
  };
};

/**
 * Where a box sits on the drawn image, as CSS percentages of the image's sides, so it stays in place at any size the
 * image is drawn at.
 */
export interface BoxPlacement {
  readonly height: string;
  readonly left: string;
  readonly top: string;
  readonly width: string;
}

/**
 * The share of a side a length in the image's own pixels takes, as a CSS percentage.
 */
const percentOf = (length: number, side: number) => {
  return `${(length / side) * 100}%`;
};

/**
 * Places a box drawn in the image's own pixels on the image as it is drawn, at any size.
 */
export const boxPlacement = (rect: BoxRect, { height, width }: Dimensions): BoxPlacement => {
  return {
    height: percentOf(rect.height, height),
    left: percentOf(rect.x, width),
    top: percentOf(rect.y, height),
    width: percentOf(rect.width, width),
  };
};

/**
 * The id of a layout row's element on the details page, which a chip citing the row links to as `#layout-<id>`.
 */
export const layoutRowAnchor = (id: LayoutElementId) => {
  return `layout-${id}`;
};
