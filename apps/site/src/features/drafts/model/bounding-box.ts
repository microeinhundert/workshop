import { Array, pipe, Predicate, Schema } from 'effect';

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
 * Whether every side of a box is a coordinate of the grid.
 */
const hasGridCoordinates: Predicate.Predicate<BoundingBox> = Array.every(isGridCoordinate);

/**
 * Whether a box reaches from its top to a lower bottom.
 */
const hasPositiveHeight: Predicate.Predicate<BoundingBox> = ([top, , bottom]) => {
  return top < bottom;
};

/**
 * Whether a box reaches from its left to a farther right.
 */
const hasPositiveWidth: Predicate.Predicate<BoundingBox> = ([, left, , right]) => {
  return left < right;
};

/**
 * Whether a box is `[top, left, bottom, right]` on the grid with a positive area.
 */
export const isValidBox: Predicate.Predicate<BoundingBox> = pipe(hasGridCoordinates, Predicate.and(hasPositiveHeight), Predicate.and(hasPositiveWidth));

/**
 * The area of a box in grid units; the whole grid is `GRID_SIZE²`.
 */
export const boxArea = ([top, left, bottom, right]: BoundingBox) => {
  return (bottom - top) * (right - left);
};
