import { Array, Option, Predicate, Result } from 'effect';

import { type BoundingBox, boxArea, GRID_SIZE, isValidBox } from '#src/features/drafts/model/bounding-box.ts';
import type { LayoutElementId } from '#src/features/drafts/model/layout-element-id.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Id of the synthesized row that places the reference person where the replaced scene person stands.
 */
const REPLACEMENT_ROW_ID = 'person_1';

/**
 * Grid units a face box may reach past its row's target box, so a measured face at the target's edge still fits.
 */
const FACE_BOX_TOLERANCE = 20;

/**
 * Smallest face box, about 1% of the image area; anything smaller is a mismeasured or degenerate box.
 */
const MIN_FACE_BOX_AREA = (GRID_SIZE * GRID_SIZE) / 100;

/**
 * The members of a layout row the face box rules read.
 */
interface FaceBoxRow {
  readonly faceBbox?: BoundingBox;
  readonly from: null | string;
  readonly id: LayoutElementId;
  readonly tgtBbox: BoundingBox | null;
}

/**
 * Fails with a ValidationError carrying the given message unless the condition holds.
 */
const check = (isValid: boolean, message: string): Result.Result<void, ValidationError> => {
  if (!isValid) {
    return Result.fail(
      ValidationError.make({
        message,
      }),
    );
  }

  return Result.void;
};

/**
 * Whether a row is the synthesized replacement of the scene person: `person_1` with no source image.
 */
const isReplacementRow = ({ from, id }: FaceBoxRow) => {
  return id === REPLACEMENT_ROW_ID && Predicate.isNull(from);
};

/**
 * Whether the inner box lies inside the outer one, allowing the tolerance on every side.
 */
const isInside = ([top, left, bottom, right]: BoundingBox, [outerTop, outerLeft, outerBottom, outerRight]: BoundingBox) => {
  return top >= outerTop - FACE_BOX_TOLERANCE && left >= outerLeft - FACE_BOX_TOLERANCE && bottom <= outerBottom + FACE_BOX_TOLERANCE && right <= outerRight + FACE_BOX_TOLERANCE;
};

/**
 * Checks a measured face box: it is a valid grid box inside the target box of the replacement row, and large enough
 * to be a face rather than a slip.
 */
const requireMeasuredFace = (faceBox: BoundingBox, targetBox: BoundingBox | null) => {
  return Result.gen(function* () {
    yield* check(isValidBox(faceBox), 'faceBbox must be [top,left,bottom,right] integers on the 0–1000 grid with positive area');
    yield* check(targetBox !== null && isInside(faceBox, targetBox), 'faceBbox must lie inside the tgtBbox of its row; measure the face on the scene canvas');
    yield* check(boxArea(faceBox) >= MIN_FACE_BOX_AREA, 'faceBbox is too small; measure a tight box around the whole face, without hair');
  });
};

/**
 * Validates a row's face box when it has one: only the `person_1` replacement row (`from: null`) may carry it, and it
 * must be a plausible face inside that row's target box.
 */
export const requireFaceBox = (row: FaceBoxRow) => {
  const faceBox = row.faceBbox;

  if (faceBox === undefined) {
    return Result.void;
  }

  return Result.flatMap(check(isReplacementRow(row), 'faceBbox belongs only on the person_1 replacement row (from: null)'), () => {
    return requireMeasuredFace(faceBox, row.tgtBbox);
  });
};

/**
 * The face box of the scene person a layout replaces, when its replacement row records one.
 */
export const replacementFaceBox = (rows: readonly FaceBoxRow[]): Option.Option<BoundingBox> => {
  return Array.findFirst(rows, (row) => {
    return Option.filter(Option.fromUndefinedOr(row.faceBbox), () => {
      return isReplacementRow(row);
    });
  });
};
