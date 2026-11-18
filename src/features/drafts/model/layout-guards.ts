import { HashSet, Result } from 'effect';

import { requirePromptReferences } from '@/features/drafts/model/reference-guards';
import { ValidationError } from '@/shared/model/domain-errors';
import type { BoundingBox, LayoutRow } from '@/shared/model/types';

const MIN_PROMPT_LENGTH = 30;

const MAX_PROMPT_LENGTH = 30_000;

const MAX_ROWS = 64;

const MAX_DESCRIPTION_LENGTH = 4000;

const GRID_SIZE = 1000;

const ROW_KEYS = 'desc,from,id,src_bbox,tgt_bbox';

const ELEMENT_ID_PATTERN = /^[a-z][a-z0-9_]*_[0-9]+$/u;

const MENTION_PATTERN = /@[A-Za-z_][\w-]*/u;

const SOURCE_REFERENCE_PATTERN = /^ref_image_[0-9]$/u;

const invalid = (message: string) => {
  return Result.fail(new ValidationError(message));
};

const check = (isValid: boolean, message: string): Result.Result<void, ValidationError> => {
  if (!isValid) {
    return invalid(message);
  }
  return Result.void;
};

const isGridCoordinate = (value: number) => {
  return Number.isInteger(value) && value >= 0 && value <= GRID_SIZE;
};

const isValidBox = (box: BoundingBox) => {
  return Array.isArray(box) && box.length === 4 && box.every(isGridCoordinate) && box[0] < box[2] && box[1] < box[3];
};

const hasRowShape = (row: unknown) => {
  return typeof row === 'object' && row !== null && Object.keys(row).toSorted().join(',') === ROW_KEYS;
};

const isFreshElementId = (id: unknown, seenIds: HashSet.HashSet<string>) => {
  return typeof id === 'string' && ELEMENT_ID_PATTERN.test(id) && !id.startsWith('ref_image_') && !HashSet.has(seenIds, id);
};

const isConcreteDescription = (description: unknown) => {
  return typeof description === 'string' && description.trim() !== '' && description.length <= MAX_DESCRIPTION_LENGTH;
};

const isAttachedSource = (from: unknown, count: number) => {
  if (from === null) {
    return true;
  }
  return typeof from === 'string' && SOURCE_REFERENCE_PATTERN.test(from) && Number(from.slice(10)) < count;
};

const requireBoxPresence = (row: LayoutRow) => {
  if (row.from === null && (row.src_bbox !== null || row.tgt_bbox === null)) {
    return invalid('New rows require null source and a target box');
  }
  if (row.from !== null && row.src_bbox === null) {
    return invalid('Reference rows need a source box');
  }
  return Result.void;
};

const requireOptionalBox = (box: BoundingBox | null) => {
  if (box === null) {
    return Result.void;
  }
  return check(isValidBox(box), 'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area');
};

const requireChangedRegion = (row: LayoutRow) => {
  const isPreservation = row.from === 'ref_image_0' && JSON.stringify(row.src_bbox) === JSON.stringify(row.tgt_bbox);
  return check(!isPreservation, 'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.');
};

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

export const validPrompt = (value: string | undefined, count = 2) => {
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

export const validateRows = (rows: LayoutRow[] | undefined, count = 2) => {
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
