import { Array, HashSet, Number, Option, Predicate, Result, Schema, String } from 'effect';

import { type BoundingBox, BoundingBoxSchema, isValidBox } from '#src/features/drafts/model/bounding-box.ts';
import { requireFaceBox } from '#src/features/drafts/model/face-box.ts';
import { type LayoutElementId, LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { ReferenceImages } from '#src/features/drafts/model/reference-images.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Most layout rows a single generation may carry.
 */
const MAX_ROWS = 64;

/**
 * Longest description a single layout row may carry.
 */
const MAX_DESCRIPTION_LENGTH = 4000;

/**
 * One row of a composition's layout: what to place, from which image and where. The replacement row may also say
 * where the face of the scene person it replaces is (`faceBbox`), which never reaches the provider's bounding boxes.
 */
export const LayoutRowSchema = Schema.Struct({
  desc: Schema.String,
  faceBbox: Schema.optionalKey(BoundingBoxSchema),
  from: Schema.NullOr(Schema.String),
  id: LayoutElementIdSchema,
  srcBbox: Schema.NullOr(BoundingBoxSchema),
  tgtBbox: Schema.NullOr(BoundingBoxSchema),
});

/**
 * One row of a composition's layout: what to place, from which image and where.
 */
export type LayoutRow = typeof LayoutRowSchema.Type;

/**
 * A ValidationError carrying the given message.
 */
const invalid = (message: string) => {
  return ValidationError.make({
    message,
  });
};

/**
 * Fails with the given message unless the condition holds.
 */
const requireThat = (isValid: boolean, message: string): Result.Result<void, ValidationError> => {
  if (!isValid) {
    return Result.fail(invalid(message));
  }

  return Result.void;
};

/**
 * Compares two optional boxes coordinate by coordinate; two missing boxes are equal.
 */
const OPTIONAL_BOX_EQUIVALENCE = Option.makeEquivalence(Array.makeEquivalence(Number.Equivalence));

/**
 * Whether a row id is not an image tag and not used by an earlier row.
 */
const isFreshElementId = (id: LayoutElementId, seenIds: HashSet.HashSet<LayoutElementId>) => {
  return !ReferenceImages.isReservedName(id) && !HashSet.has(seenIds, id);
};

/**
 * Whether a row description is non-blank and within the length limit.
 */
const isConcreteDescription = (description: string) => {
  return String.isNonEmpty(String.trim(description)) && String.length(description) <= MAX_DESCRIPTION_LENGTH;
};

/**
 * Whether a row's source is null (a new element) or the tag of an attached image.
 */
const isAttachedSource = (from: null | string, images: ReferenceImages) => {
  return Predicate.isNull(from) || images.isImageTag(from);
};

/**
 * Checks that new elements have only a target box and that elements taken from a
 * reference have a source box.
 */
const requireBoxPresence = (row: LayoutRow) => {
  if (Predicate.isNull(row.from) && (Predicate.isNotNull(row.srcBbox) || Predicate.isNull(row.tgtBbox))) {
    return Result.fail(invalid('New rows require null source and a target box'));
  }

  if (Predicate.isNotNull(row.from) && Predicate.isNull(row.srcBbox)) {
    return Result.fail(invalid('Reference rows need a source box'));
  }

  return Result.void;
};

/**
 * Validates a box when one is present.
 */
const requireOptionalBox = (box: BoundingBox | null) => {
  if (Predicate.isNull(box)) {
    return Result.void;
  }

  return requireThat(isValidBox(box), 'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area');
};

/**
 * Rejects rows that copy a region of the scene onto itself, because preservation boxes
 * confuse the model and are disabled.
 */
const requireChangedRegion = (row: LayoutRow, images: ReferenceImages) => {
  const isPreservation = images.isSceneTag(row.from) && OPTIONAL_BOX_EQUIVALENCE(Option.fromNullOr(row.srcBbox), Option.fromNullOr(row.tgtBbox));

  return requireThat(!isPreservation, 'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.');
};

/**
 * Validates one layout row against the attached images and the ids of earlier rows.
 */
const requireRow = (row: LayoutRow, images: ReferenceImages, seenIds: HashSet.HashSet<LayoutElementId>) => {
  return Result.gen(function* () {
    yield* requireThat(isFreshElementId(row.id, seenIds), 'Use unique lowercase element IDs ending in _1, _2, etc.');
    yield* requireThat(isConcreteDescription(row.desc), 'Each box needs a concrete description');
    yield* requireThat(isAttachedSource(row.from, images), 'Box references must match an attached image in the draft referenceMap');
    yield* images.requireCitations(row.desc);
    yield* requireBoxPresence(row);
    yield* requireOptionalBox(row.srcBbox);
    yield* requireOptionalBox(row.tgtBbox);
    yield* requireChangedRegion(row, images);
    yield* requireFaceBox(row);
  });
};

/**
 * Validates every layout row in order, each against the ids of the rows before it.
 */
const requireRowsInOrder = (rows: readonly LayoutRow[], images: ReferenceImages) => {
  const noIds: Result.Result<HashSet.HashSet<LayoutElementId>, ValidationError> = Result.succeed(HashSet.empty());

  return Array.reduce(rows, noIds, (seenIds, row) => {
    return Result.flatMap(seenIds, (ids) => {
      return Result.map(requireRow(row, images, ids), () => {
        return HashSet.add(ids, row.id);
      });
    });
  });
};

/**
 * Validates every layout row in order against the numbered images and returns the rows.
 */
export const requireLayoutRows = (rows: readonly LayoutRow[] | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(rows) || !Array.isReadonlyArrayNonEmpty(rows) || Array.length(rows) > MAX_ROWS) {
      return yield* Result.fail(invalid('Save 1–64 measured bounding-box rows before generating'));
    }

    yield* requireRowsInOrder(rows, images);

    return rows;
  });
};
