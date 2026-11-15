function validPrompt(value) {
  if (typeof value !== 'string' || value.trim().length < 30 || value.length > 30000)
    throw Error('Provide a complete composition prompt');
  if (/@[A-Za-z_][\w-]*/.test(value))
    throw Error('Use image 1 for the scene and image 2 for the person');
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
    throw Error(
      'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area',
    );
}
function validateRows(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 64)
    throw Error('Save 1–64 measured bounding-box rows before generating');
  const ids = new Set();
  for (const r of rows) {
    if (
      !r ||
      typeof r !== 'object' ||
      Object.keys(r).sort().join(',') !== 'desc,from,id,src_bbox,tgt_bbox'
    )
      throw Error('Each row needs exactly id, from, src_bbox, tgt_bbox, desc');
    if (
      typeof r.id !== 'string' ||
      !/^[a-z][a-z0-9_]*_[0-9]+$/.test(r.id) ||
      /^ref_image_/.test(r.id) ||
      ids.has(r.id)
    )
      throw Error('Use unique lowercase element IDs ending in _1, _2, etc.');
    ids.add(r.id);
    if (typeof r.desc !== 'string' || !r.desc.trim() || r.desc.length > 4000)
      throw Error('Each box needs a concrete description');
    if (r.from !== null && !['ref_image_0', 'ref_image_1'].includes(r.from))
      throw Error('Box references must be ref_image_0 (base) or ref_image_1 (person)');
    if (r.from === null) {
      if (r.src_bbox !== null || r.tgt_bbox === null)
        throw Error('New rows require null source and a target box');
    } else if (r.src_bbox === null) throw Error('Reference rows need a source box');
    if (r.src_bbox !== null) checkBox(r.src_bbox);
    if (r.tgt_bbox !== null) checkBox(r.tgt_bbox);
    if (
      r.from === 'ref_image_0' &&
      JSON.stringify(r.src_bbox) === JSON.stringify(r.tgt_bbox)
    )
      throw Error(
        'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.',
      );
  }
  return JSON.parse(JSON.stringify(rows));
}
export class ReplacementLayout {
  constructor({ prompt, boxes }) {
    this.caption = validPrompt(prompt);
    this.rows = validateRows(boxes).map((row) => new ReplacementRegion(row));
  }
  toPrompt() {
    const actions = this.rows.map((region) => region.instruction()).join(' ');
    return (
      'Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n' +
      this.caption +
      '\n\n' +
      actions +
      '\n' +
      JSON.stringify(this.rows)
    );
  }
}

class ReplacementRegion {
  #row;
  constructor(row) {
    this.#row = structuredClone(row);
  }
  instruction() {
    const { id, from, tgt_bbox, desc } = this.#row;
    const tag = '<' + id + '>';
    if (tgt_bbox === null)
      return 'Remove ' + tag + ' from <' + from + '> and restore the scene behind it.';
    if (from === null) return 'Create ' + tag + ' in its target box: ' + desc + '.';
    return 'Place ' + tag + ' from <' + from + '> in its target box: ' + desc + '.';
  }
  toJSON() {
    return structuredClone(this.#row);
  }
}
export { validPrompt, validateRows };
