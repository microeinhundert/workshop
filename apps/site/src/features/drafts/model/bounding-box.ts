import { Array, Schema } from 'effect';

/**
 * Box coordinates are integers on a square grid of this size, independent of the image resolution.
 */
export const GRID_SIZE = 1000;

/**
 * A box as `[top, left, bottom, right]` on the layout grid.
 */
export const BoundingBoxSchema = Schema.Tuple([Schema.Finite, Schema.Finite, Schema.Finite, Schema.Finite]).annotate({
  identifier: 'BoundingBox',
});

/**
 * A box as `[top, left, bottom, right]` on the layout grid.
 */
export type BoundingBox = typeof BoundingBoxSchema.Type;

/**
 * Whether a value is an integer coordinate on the layout grid.
 */
const isGridCoordinate = Schema.is(
  Schema.Int.check(
    Schema.isBetween({
      maximum: GRID_SIZE,
      minimum: 0,
    }),
  ),
);

/**
 * Whether a box is `[top, left, bottom, right]` on the grid with a positive area.
 */
export const isValidBox = (box: BoundingBox) => {
  const [top, left, bottom, right] = box;

  return Array.every(box, isGridCoordinate) && top < bottom && left < right;
};

/**
 * The area of a box in grid units; the whole grid is `GRID_SIZE²`.
 */
export const boxArea = ([top, left, bottom, right]: BoundingBox) => {
  return (bottom - top) * (right - left);
};
