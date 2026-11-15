import { validPrompt, validateRows } from './layout-guards.js';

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
