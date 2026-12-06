import { Array, Function, Option, pipe, Predicate, Schema } from 'effect';

import { type BoundingBox, GRID_SIZE } from '#src/features/drafts/model/bounding-box.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import type { LayoutRow } from '#src/features/drafts/model/layout-rows.ts';

/**
 * A box as `[top, left, bottom, right]` in fractions of the image, from 0 to 1: FLUX 3.1 Image's
 * `[y_min, x_min, y_max, x_max]`.
 */
export const ImageBoxSchema = Schema.Tuple([Schema.Finite, Schema.Finite, Schema.Finite, Schema.Finite]).annotate({
  identifier: 'ImageBox',
});

/**
 * A box as `[top, left, bottom, right]` in fractions of the image.
 */
type ImageBox = typeof ImageBoxSchema.Type;

/**
 * One element of FLUX 3.1 Image's bounding boxes: the element the prompt cites as `<id>`, what it is, and where it
 * goes. `from` names the reference it is taken from (`ref_image_N`, with its `sourceBox` there) or is `target` for a
 * new element; `targetBox` is its box in the output, null to remove it. The BFL adapter sends it under BFL's key names.
 */
export const FluxBoundingBoxSchema = Schema.Struct({
  desc: Schema.String,
  from: Schema.String,
  id: LayoutElementIdSchema,
  sourceBox: Schema.optionalKey(ImageBoxSchema),
  targetBox: Schema.NullOr(ImageBoxSchema),
});

/**
 * One element of FLUX 3.1 Image's bounding boxes.
 */
export type FluxBoundingBox = typeof FluxBoundingBoxSchema.Type;

/**
 * A layout box on the grid as fractions of the image.
 */
const fractionOf = ([top, left, bottom, right]: BoundingBox): ImageBox => {
  return [top / GRID_SIZE, left / GRID_SIZE, bottom / GRID_SIZE, right / GRID_SIZE];
};

/**
 * The output box of a row as fractions of the image, null for a removal.
 */
const targetOf = (targetBox: BoundingBox | null) => {
  return pipe(targetBox, Option.fromNullOr, Option.map(fractionOf), Option.getOrNull);
};

/**
 * The source box of a row taken from a reference, as fractions of the image; nothing when the row gives none.
 */
const sourceOf = (sourceBox: BoundingBox | null) => {
  return Option.match(Option.fromNullOr(sourceBox), {
    onNone: Function.constant({}),
    onSome: (box) => {
      return {
        sourceBox: fractionOf(box),
      };
    },
  });
};

/**
 * One layout row as FLUX 3.1 Image reads it: a new element (`from: null`) is generated in its target box, one from a
 * reference is moved from its source box there or removed. The face box is Studio's own and is never sent.
 */
const fluxBoundingBox = ({ desc, from, id, srcBbox: sourceBox, tgtBbox: targetBox }: LayoutRow): FluxBoundingBox => {
  if (Predicate.isNull(from)) {
    return {
      desc,
      from: 'target',
      id,
      targetBox: targetOf(targetBox),
    };
  }

  return {
    desc,
    from,
    id,
    ...sourceOf(sourceBox),
    targetBox: targetOf(targetBox),
  };
};

/**
 * The layout rows as FLUX 3.1 Image's `bounding_boxes`, in their order.
 */
export const fluxBoundingBoxes = (rows: readonly LayoutRow[]) => {
  return Array.map(rows, fluxBoundingBox);
};
