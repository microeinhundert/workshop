import { immutableSnapshot } from '../shared/snapshot.js';
import { requirePromptReferences } from './reference-guards.js';
import { validPrompt, validateRows } from './layout-guards.js';

export class ReplacementLayout {
  constructor({ prompt, boxes, references = [] }) {
    this.caption = validPrompt(prompt, 2 + references.length);
    for (const reference of references)
      requirePromptReferences(reference.purpose, 2 + references.length);
    this.references = immutableSnapshot(references);
    this.rows = Object.freeze(
      validateRows(boxes, 2 + references.length).map(
        (row) => new ReplacementRegion(row),
      ),
    );
    Object.freeze(this);
  }
  toPrompt() {
    const actions = this.rows.map((region) => region.instruction()).join(' ');
    return (
      'Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n' +
      (this.references.length
        ? this.references
            .map(
              (reference, index) =>
                `Use <ref_image_${index + 2}> (image ${index + 3}) for ${reference.key}: ${reference.purpose}.`,
            )
            .join('\n') + '\n\n'
        : '') +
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
    this.#row = immutableSnapshot(row);
    Object.freeze(this);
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
