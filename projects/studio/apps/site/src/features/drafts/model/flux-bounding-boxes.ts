import { Array, Option, pipe, Predicate, Schema } from 'effect';

import { type BoundingBox, BoundingBoxSchema, GRID_SIZE } from '#src/features/drafts/model/bounding-box.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import type { LayoutRow } from '#src/features/drafts/model/layout-rows.ts';

/**
 * One entry of FLUX 3.1 Image's `bounding_boxes`: the element the prompt cites as `<id>`, what it is, and where it goes.
 * `from` names the reference it is taken from (`ref_image_N`, with its `src_bbox` there) or is `target` for a new
 * element; `tgt_bbox` is its box in the output, null to remove it. Boxes are `[y_min, x_min, y_max, x_max]` as
 * fractions of the image, the order of a layout row's `[top, left, bottom, right]`.
 */
export const FluxBoundingBoxSchema = Schema.Struct({
  desc: Schema.String,
  from: Schema.String,
  id: LayoutElementIdSchema,
  src_bbox: Schema.optionalKey(BoundingBoxSchema),
  tgt_bbox: Schema.NullOr(BoundingBoxSchema),
});

/**
 * One entry of FLUX 3.1 Image's `bounding_boxes`.
 */
export type FluxBoundingBox = typeof FluxBoundingBoxSchema.Type;

/**
 * A layout box on the grid as fractions of the image.
 */
const fractionOf = ([top, left, bottom, right]: BoundingBox): BoundingBox => {
  return [top / GRID_SIZE, left / GRID_SIZE, bottom / GRID_SIZE, right / GRID_SIZE];
};

/**
 * The output box of a row as fractions of the image, null for a removal.
 */
const targetOf = (targetBox: BoundingBox | null) => {
  return pipe(targetBox, Option.fromNullOr, Option.map(fractionOf), Option.getOrNull);
};

/**
 * One layout row as FLUX 3.1 Image reads it: a new element (`from: null`) is generated in its target box, one from a
 * reference is moved from its source box there or removed. The face box is Studio's own and is never sent.
 */
const fluxBoundingBox = ({ desc, from, id, srcBbox: sourceBox, tgtBbox: targetBox }: LayoutRow): FluxBoundingBox => {
  if (Predicate.isNull(from) || Predicate.isNull(sourceBox)) {
    return {
      desc,
      from: 'target',
      id,
      tgt_bbox: targetOf(targetBox),
    };
  }

  return {
    desc,
    from,
    id,
    src_bbox: fractionOf(sourceBox),
    tgt_bbox: targetOf(targetBox),
  };
};

/**
 * The layout rows as FLUX 3.1 Image's `bounding_boxes`, in their order.
 */
export const fluxBoundingBoxes = (rows: readonly LayoutRow[]) => {
  return Array.map(rows, fluxBoundingBox);
};
