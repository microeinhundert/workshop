import { HashSet, Result } from 'effect';

import { requirePromptReferences } from '@/features/drafts/model/reference-guards';
import { ValidationError } from '@/shared/model/domain-errors';
import type { BoundingBox, LayoutRow } from '@/shared/model/types';

/**
 * Shortest prompt accepted; shorter text cannot describe a complete composition.
 */
const MIN_PROMPT_LENGTH = 30;

/**
 * Longest prompt accepted, which keeps the provider request within its limits.
 */
const MAX_PROMPT_LENGTH = 30_000;

/**
 * Most layout rows a single generation may carry.
 */
const MAX_ROWS = 64;

/**
 * Longest description a single layout row may carry.
 */
const MAX_DESCRIPTION_LENGTH = 4000;

/**
 * Box coordinates are integers on a square grid of this size, independent of the image
 * resolution.
 */
const GRID_SIZE = 1000;

/**
 * Sorted, comma-joined keys every layout row must have exactly.
 */
const ROW_KEYS = 'desc,from,id,src_bbox,tgt_bbox';

/**
 * Element ids are lowercase words ending in a numeric suffix such as `jacket_1`.
 */
const ELEMENT_ID_PATTERN = /^[a-z][a-z0-9_]*_[0-9]+$/u;

/**
 * Matches `@name` mentions, which the provider does not understand; images are cited by
 * number instead.
 */
const MENTION_PATTERN = /@[A-Za-z_][\w-]*/u;

/**
 * Matches the `ref_image_N` tags a row may name as its source image.
 */
const SOURCE_REFERENCE_PATTERN = /^ref_image_[0-9]$/u;

/**
 * Fails with a ValidationError carrying the given message.
 */
const invalid = (message: string) => {
  return Result.fail(new ValidationError(message));
};

/**
 * Fails with the given message unless the condition holds.
 */
const check = (isValid: boolean, message: string): Result.Result<void, ValidationError> => {
  if (!isValid) {
    return invalid(message);
  }

  return Result.void;
};

/**
 * Whether a value is an integer coordinate on the layout grid.
 */
const isGridCoordinate = (value: number) => {
  return Number.isInteger(value) && value >= 0 && value <= GRID_SIZE;
};

/**
 * Whether a box is `[top, left, bottom, right]` on the grid with a positive area.
 */
const isValidBox = (box: BoundingBox) => {
  return Array.isArray(box) && box.length === 4 && box.every(isGridCoordinate) && box[0] < box[2] && box[1] < box[3];
};

/**
 * Whether a row is an object with exactly the expected keys.
 */
const hasRowShape = (row: unknown) => {
  return typeof row === 'object' && row !== null && Object.keys(row).toSorted().join(',') === ROW_KEYS;
};

/**
 * Whether a row id is well formed, not an image tag and not used by an earlier row.
 */
const isFreshElementId = (id: unknown, seenIds: HashSet.HashSet<string>) => {
  return typeof id === 'string' && ELEMENT_ID_PATTERN.test(id) && !id.startsWith('ref_image_') && !HashSet.has(seenIds, id);
};

/**
 * Whether a row description is non-blank and within the length limit.
 */
const isConcreteDescription = (description: unknown) => {
  return typeof description === 'string' && description.trim() !== '' && description.length <= MAX_DESCRIPTION_LENGTH;
};

/**
 * Whether a row's source is null (a new element) or the tag of an attached image.
 */
const isAttachedSource = (from: unknown, count: number) => {
  if (from === null) {
    return true;
  }

  return typeof from === 'string' && SOURCE_REFERENCE_PATTERN.test(from) && Number(from.slice(10)) < count;
};

/**
 * Checks that new elements have only a target box and that elements taken from a
 * reference have a source box.
 */
const requireBoxPresence = (row: LayoutRow) => {
  if (row.from === null && (row.src_bbox !== null || row.tgt_bbox === null)) {
    return invalid('New rows require null source and a target box');
  }

  if (row.from !== null && row.src_bbox === null) {
    return invalid('Reference rows need a source box');
  }

  return Result.void;
};

/**
 * Validates a box when one is present.
 */
const requireOptionalBox = (box: BoundingBox | null) => {
  if (box === null) {
    return Result.void;
  }

  return check(isValidBox(box), 'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area');
};

/**
 * Rejects rows that copy a region of the scene onto itself, because preservation boxes
 * confuse the model and are disabled.
 */
const requireChangedRegion = (row: LayoutRow) => {
  const isPreservation = row.from === 'ref_image_0' && JSON.stringify(row.src_bbox) === JSON.stringify(row.tgt_bbox);

  return check(!isPreservation, 'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.');
};

/**
 * Validates one layout row against the attached images and the ids of earlier rows.
 */
const requireRow = (row: LayoutRow, count: number, seenIds: HashSet.HashSet<string>) => {
  return Result.gen(function* () {
    yield* check(hasRowShape(row), 'Each row needs exactly id, from, src_bbox, tgt_bbox, desc');
    yield* check(isFreshElementId(row.id, seenIds), 'Use unique lowercase element IDs ending in _1, _2, etc.');
    yield* check(isConcreteDescription(row.desc), 'Each box needs a concrete description');
    yield* check(isAttachedSource(row.from, count), 'Box references must match an attached image in the draft reference_map');
    yield* requirePromptReferences(row.desc, count);
    yield* requireBoxPresence(row);
    yield* requireOptionalBox(row.src_bbox);
    yield* requireOptionalBox(row.tgt_bbox);
    yield* requireChangedRegion(row);
  });
};

/**
 * Validates a composition prompt and returns it, checking its length, rejecting
 * `@mentions` and ensuring it cites only attached images.
 */
export const requirePrompt = (value: string | undefined, count = 2) => {
  return Result.gen(function* () {
    if (typeof value !== 'string' || value.trim().length < MIN_PROMPT_LENGTH || value.length > MAX_PROMPT_LENGTH) {
      return yield* invalid('Provide a complete composition prompt');
    }

    if (MENTION_PATTERN.test(value)) {
      return yield* invalid('Use image 1 for the scene and image 2 for the person');
    }

    yield* requirePromptReferences(value, count);

    return value;
  });
};

/**
 * Validates every layout row in order and returns a deep copy of the rows, so later
 * changes to the input cannot alter the saved layout.
 */
export const requireLayoutRows = (rows: LayoutRow[] | undefined, count = 2) => {
  return Result.gen(function* () {
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_ROWS) {
      return yield* invalid('Save 1–64 measured bounding-box rows before generating');
    }

    let seenIds = HashSet.empty<string>();

    for (const row of rows) {
      yield* requireRow(row, count, seenIds);
      seenIds = HashSet.add(seenIds, row.id);
    }

    return structuredClone(rows);
  });
};
