import { requirePromptReferences } from './reference-guards.js';
import { ValidationError } from './errors.js';

export function validPrompt(value, referenceCount = 2) {
  if (typeof value !== 'string' || value.trim().length < 30 || value.length > 30000)
    throw new ValidationError('Provide a complete composition prompt');
  if (/@[A-Za-z_][\w-]*/.test(value))
    throw new ValidationError('Use image 1 for the scene and image 2 for the person');
  requirePromptReferences(value, referenceCount);
  return value;
}
function checkBox(box) {
  if (
    !Array.isArray(box) ||
    box.length !== 4 ||
    box.some((x) => !Number.isInteger(x) || x < 0 || x > 1000) ||
    box[0] >= box[2] ||
    box[1] >= box[3]
  )
    throw new ValidationError(
      'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area',
    );
}
export function validateRows(rows, referenceCount = 2) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 64)
    throw new ValidationError('Save 1–64 measured bounding-box rows before generating');
  const ids = new Set();
  for (const r of rows) {
    requireRowShape(r);
    requireRowIdentity(r, ids);
    ids.add(r.id);
    requireRowDescription(r);
    requireRowReference(r, referenceCount);
    requirePromptReferences(r.desc, referenceCount);
    requireRowBoxes(r);
    requireChangedRegion(r);
  }
  return JSON.parse(JSON.stringify(rows));
}

function requireRowShape(r) {
  if (
    !r ||
    typeof r !== 'object' ||
    Object.keys(r).sort().join(',') !== 'desc,from,id,src_bbox,tgt_bbox'
  )
    throw new ValidationError(
      'Each row needs exactly id, from, src_bbox, tgt_bbox, desc',
    );
}

function requireRowIdentity(r, ids) {
  if (
    typeof r.id !== 'string' ||
    !/^[a-z][a-z0-9_]*_[0-9]+$/.test(r.id) ||
    /^ref_image_/.test(r.id) ||
    ids.has(r.id)
  )
    throw new ValidationError(
      'Use unique lowercase element IDs ending in _1, _2, etc.',
    );
}

function requireRowDescription(r) {
  if (typeof r.desc !== 'string' || !r.desc.trim() || r.desc.length > 4000)
    throw new ValidationError('Each box needs a concrete description');
}

function requireRowReference(r, referenceCount) {
  if (
    r.from !== null &&
    (typeof r.from !== 'string' ||
      !/^ref_image_[0-9]$/.test(r.from) ||
      Number(r.from.slice(10)) >= referenceCount)
  )
    throw new ValidationError(
      'Box references must match an attached image in the draft reference_map',
    );
}

function requireRowBoxes(r) {
  if (r.from === null) {
    if (r.src_bbox !== null || r.tgt_bbox === null)
      throw new ValidationError('New rows require null source and a target box');
  } else if (r.src_bbox === null)
    throw new ValidationError('Reference rows need a source box');
  if (r.src_bbox !== null) checkBox(r.src_bbox);
  if (r.tgt_bbox !== null) checkBox(r.tgt_bbox);
}

function requireChangedRegion(r) {
  if (
    r.from === 'ref_image_0' &&
    JSON.stringify(r.src_bbox) === JSON.stringify(r.tgt_bbox)
  )
    throw new ValidationError(
      'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.',
    );
}
