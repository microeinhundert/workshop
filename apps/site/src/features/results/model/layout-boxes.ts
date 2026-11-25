import { Array, Function, Option } from 'effect';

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
 * A box as its coordinates read, `top, left, bottom, right` on the layout grid.
 */
const boxCoordinates = (box: BoundingBox) => {
  const coordinates = Array.map(box, (coordinate) => {
    return `${coordinate}`;
  });

  return Array.join(coordinates, ', ');
};

/**
 * A row's box as its coordinates read, or the given text when the row has none, such as the target of a removal.
 */
export const boxLabel = (box: BoundingBox | null, whenAbsent: string) => {
  return Option.match(Option.fromNullOr(box), {
    onNone: Function.constant(whenAbsent),
    onSome: boxCoordinates,
  });
};

/**
 * The id of a layout row's element on the details page, which a chip citing the row links to as `#layout-<id>`.
 */
export const layoutRowAnchor = (id: LayoutElementId) => {
  return `layout-${id}`;
};
