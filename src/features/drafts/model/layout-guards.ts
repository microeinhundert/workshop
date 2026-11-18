import { Array, HashSet, Number, Option, pipe, Predicate, Result, Schema, String } from 'effect';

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
  return Result.fail(new ValidationError({ message }));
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
const isGridCoordinate = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: GRID_SIZE, minimum: 0 })));

/**
 * Compares two optional boxes coordinate by coordinate; two missing boxes are equal.
 */
const OPTIONAL_BOX_EQUIVALENCE = Option.makeEquivalence(Array.makeEquivalence(Number.Equivalence));

/**
 * Whether a box is `[top, left, bottom, right]` on the grid with a positive area.
 */
const isValidBox = (box: BoundingBox) => {
  const [top, left, bottom, right] = box;

  return Array.every(box, isGridCoordinate) && top < bottom && left < right;
};

/**
 * Whether a row id is well formed, not an image tag and not used by an earlier row.
 */
const isFreshElementId = (id: string, seenIds: HashSet.HashSet<string>) => {
  return ELEMENT_ID_PATTERN.test(id) && !String.startsWith('ref_image_')(id) && !HashSet.has(seenIds, id);
};

/**
 * Whether a row description is non-blank and within the length limit.
 */
const isConcreteDescription = (description: string) => {
  return String.isNonEmpty(String.trim(description)) && String.length(description) <= MAX_DESCRIPTION_LENGTH;
};

/**
 * Zero-based image index named by a `ref_image_N` tag.
 */
const taggedImageIndex = (tag: string) => {
  return pipe(tag, String.slice(10), Number.parse);
};

/**
 * Whether a row's source is null (a new element) or the tag of an attached image.
 */
const isAttachedSource = (from: null | string, count: number) => {
  return Option.match(Option.fromNullOr(from), {
    onNone: () => {
      return true;
    },
    onSome: (tag) => {
      return SOURCE_REFERENCE_PATTERN.test(tag) && Option.exists(taggedImageIndex(tag), Number.isLessThan(count));
    },
  });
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
  const isPreservation = row.from === 'ref_image_0' && OPTIONAL_BOX_EQUIVALENCE(Option.fromNullOr(row.src_bbox), Option.fromNullOr(row.tgt_bbox));

  return check(!isPreservation, 'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.');
};

/**
 * Validates one layout row against the attached images and the ids of earlier rows.
 */
const requireRow = (row: LayoutRow, count: number, seenIds: HashSet.HashSet<string>) => {
  return Result.gen(function* () {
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
 * Whether a prompt has a complete composition's length.
 */
const hasPromptLength = (value: string) => {
  return String.length(String.trim(value)) >= MIN_PROMPT_LENGTH && String.length(value) <= MAX_PROMPT_LENGTH;
};

/**
 * Validates a composition prompt and returns it, checking its length, rejecting
 * `@mentions` and ensuring it cites only attached images.
 */
export const requirePrompt = (value: string | undefined, count = 2) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(value) || !hasPromptLength(value)) {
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
 * Validates every layout row in order, each against the ids of the rows before it.
 */
const requireRowsInOrder = (rows: readonly LayoutRow[], count: number) => {
  const noIds: Result.Result<HashSet.HashSet<string>, ValidationError> = Result.succeed(HashSet.empty());

  return Array.reduce(rows, noIds, (seenIds, row) => {
    return Result.flatMap(seenIds, (ids) => {
      return Result.map(requireRow(row, count, ids), () => {
        return HashSet.add(ids, row.id);
      });
    });
  });
};

/**
 * Validates every layout row in order and returns a deep copy of the rows, so later
 * changes to the input cannot alter the saved layout.
 */
export const requireLayoutRows = (rows: LayoutRow[] | undefined, count = 2) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(rows) || !Array.isArrayNonEmpty(rows) || Array.length(rows) > MAX_ROWS) {
      return yield* invalid('Save 1–64 measured bounding-box rows before generating');
    }

    yield* requireRowsInOrder(rows, count);

    return structuredClone(rows);
  });
};
