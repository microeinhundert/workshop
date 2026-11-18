import { Result } from 'effect';
import type { CompositionRecord, LayoutRow, OptionalReference } from './types.ts';
import { immutableSnapshot } from '../shared/snapshot.ts';
import { requirePromptReferences } from './reference-guards.ts';
import { validPrompt, validateRows } from './layout-guards.ts';

export class ReplacementLayout {
  readonly caption: string;
  readonly references: readonly OptionalReference[];
  readonly rows: readonly ReplacementRegion[];
  private constructor(
    caption: string,
    references: readonly OptionalReference[],
    rows: LayoutRow[],
  ) {
    this.caption = caption;
    this.references = immutableSnapshot(references);
    this.rows = Object.freeze(rows.map((row) => new ReplacementRegion(row)));
    Object.freeze(this);
  }
  static make({
    prompt,
    boxes,
    references = [],
  }: Pick<CompositionRecord, 'prompt' | 'boxes' | 'references'>) {
    return Result.gen(function* () {
      const caption = yield* validPrompt(prompt, 2 + references.length);
      for (const reference of references)
        yield* requirePromptReferences(reference.purpose, 2 + references.length);
      const rows = yield* validateRows(boxes, 2 + references.length);
      return new ReplacementLayout(caption, references, rows);
    });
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
  #row: LayoutRow;
  constructor(row: LayoutRow) {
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
