import { Result } from 'effect';

import { validateRows, validPrompt } from '@/features/drafts/model/layout-guards';
import { requirePromptReferences } from '@/features/drafts/model/reference-guards';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import type { CompositionRecord, LayoutRow, OptionalReference } from '@/shared/model/types';

export { validateRows, validPrompt } from '@/features/drafts/model/layout-guards';

const PRIMARY_IMAGE_COUNT = 2;

const PROMPT_PREAMBLE = 'Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n';

const referenceSection = (references: readonly OptionalReference[]) => {
  if (references.length === 0) {
    return '';
  }
  const lines = references.map((reference, index) => {
    return `Use <ref_image_${index + 2}> (image ${index + 3}) for ${reference.key}: ${reference.purpose}.`;
  });
  return `${lines.join('\n')}\n\n`;
};

class ReplacementRegion {
  readonly #row: LayoutRow;

  constructor(row: LayoutRow) {
    this.#row = immutableSnapshot(row);
    Object.freeze(this);
  }

  instruction() {
    const { desc, from, id, tgt_bbox: targetBox } = this.#row;
    const tag = `<${id}>`;
    if (targetBox === null) {
      return `Remove ${tag} from <${String(from)}> and restore the scene behind it.`;
    }
    if (from === null) {
      return `Create ${tag} in its target box: ${desc}.`;
    }
    return `Place ${tag} from <${from}> in its target box: ${desc}.`;
  }

  toJSON() {
    return structuredClone(this.#row);
  }
}

export class ReplacementLayout {
  readonly caption: string;
  readonly references: readonly OptionalReference[];
  readonly rows: readonly ReplacementRegion[];

  private constructor(caption: string, references: readonly OptionalReference[], rows: LayoutRow[]) {
    this.caption = caption;
    this.references = immutableSnapshot(references);
    this.rows = Object.freeze(
      rows.map((row) => {
        return new ReplacementRegion(row);
      }),
    );
    Object.freeze(this);
  }

  static make({ boxes, prompt, references = [] }: Pick<CompositionRecord, 'boxes' | 'prompt' | 'references'>) {
    return Result.gen(function* () {
      const imageCount = PRIMARY_IMAGE_COUNT + references.length;
      const caption = yield* validPrompt(prompt, imageCount);
      for (const reference of references) {
        yield* requirePromptReferences(reference.purpose, imageCount);
      }
      const rows = yield* validateRows(boxes, imageCount);
      return new ReplacementLayout(caption, references, rows);
    });
  }

  toPrompt() {
    const actions = this.rows
      .map((region) => {
        return region.instruction();
      })
      .join(' ');
    return `${PROMPT_PREAMBLE}${referenceSection(this.references)}${this.caption}\n\n${actions}\n${JSON.stringify(this.rows)}`;
  }
}
