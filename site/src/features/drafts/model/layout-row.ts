import { Schema } from 'effect';

/**
 * Bounding box of a layout row as a tuple of four numbers.
 */
const BoundingBoxSchema = Schema.Tuple([Schema.Finite, Schema.Finite, Schema.Finite, Schema.Finite]);

/**
 * Bounding box of a layout row as a tuple of four numbers.
 */
export type BoundingBox = typeof BoundingBoxSchema.Type;

/**
 * One row of a composition's layout: what to place, from which image and where.
 */
export const LayoutRowSchema = Schema.Struct({
  desc: Schema.String,
  from: Schema.NullOr(Schema.String),
  id: Schema.String,
  src_bbox: Schema.NullOr(BoundingBoxSchema),
  tgt_bbox: Schema.NullOr(BoundingBoxSchema),
});

/**
 * One row of a composition's layout: what to place, from which image and where.
 */
export type LayoutRow = typeof LayoutRowSchema.Type;
