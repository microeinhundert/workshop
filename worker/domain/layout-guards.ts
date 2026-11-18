import { Result } from 'effect';
import type { LayoutRow, BoundingBox } from './types.ts';
import { requirePromptReferences } from './reference-guards.ts';
import { ValidationError } from './errors.ts';
const invalid = (message: string) => Result.fail(new ValidationError(message));
export function validPrompt(value: string | undefined, count = 2) {
  return Result.gen(function* () {
    if (typeof value !== 'string' || value.trim().length < 30 || value.length > 30000)
      return yield* invalid('Provide a complete composition prompt');
    if (/@[A-Za-z_][\w-]*/.test(value))
      return yield* invalid('Use image 1 for the scene and image 2 for the person');
    yield* requirePromptReferences(value, count);
    return value;
  });
}
function checkBox(box: BoundingBox | null) {
  return Array.isArray(box) &&
    box.length === 4 &&
    box.every((x) => Number.isInteger(x) && x >= 0 && x <= 1000) &&
    box[0] < box[2] &&
    box[1] < box[3]
    ? Result.succeed(undefined)
    : invalid(
        'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area',
      );
}
export function validateRows(rows: LayoutRow[] | undefined, count = 2) {
  return Result.gen(function* () {
    if (!Array.isArray(rows) || !rows.length || rows.length > 64)
      return yield* invalid('Save 1–64 measured bounding-box rows before generating');
    const ids = new Set<string>();
    for (const row of rows) {
      if (
        !row ||
        typeof row !== 'object' ||
        Object.keys(row).sort().join(',') !== 'desc,from,id,src_bbox,tgt_bbox'
      )
        return yield* invalid(
          'Each row needs exactly id, from, src_bbox, tgt_bbox, desc',
        );
      if (
        typeof row.id !== 'string' ||
        !/^[a-z][a-z0-9_]*_[0-9]+$/.test(row.id) ||
        /^ref_image_/.test(row.id) ||
        ids.has(row.id)
      )
        return yield* invalid(
          'Use unique lowercase element IDs ending in _1, _2, etc.',
        );
      ids.add(row.id);
      if (typeof row.desc !== 'string' || !row.desc.trim() || row.desc.length > 4000)
        return yield* invalid('Each box needs a concrete description');
      if (
        row.from !== null &&
        (typeof row.from !== 'string' ||
          !/^ref_image_[0-9]$/.test(row.from) ||
          Number(row.from.slice(10)) >= count)
      )
        return yield* invalid(
          'Box references must match an attached image in the draft reference_map',
        );
      yield* requirePromptReferences(row.desc, count);
      if (row.from === null && (row.src_bbox !== null || row.tgt_bbox === null))
        return yield* invalid('New rows require null source and a target box');
      if (row.from !== null && row.src_bbox === null)
        return yield* invalid('Reference rows need a source box');
      if (row.src_bbox !== null) yield* checkBox(row.src_bbox);
      if (row.tgt_bbox !== null) yield* checkBox(row.tgt_bbox);
      if (
        row.from === 'ref_image_0' &&
        JSON.stringify(row.src_bbox) === JSON.stringify(row.tgt_bbox)
      )
        return yield* invalid(
          'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.',
        );
    }
    return structuredClone(rows);
  });
}
