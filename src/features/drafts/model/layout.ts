import { Result } from 'effect';

import { requireLayoutRows, requirePrompt } from '@/features/drafts/model/layout-guards';
import { requirePromptReferences } from '@/features/drafts/model/reference-guards';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import type { CompositionRecord, LayoutRow, OptionalReference } from '@/shared/model/types';

export { requireLayoutRows, requirePrompt } from '@/features/drafts/model/layout-guards';

/**
 * Scene and person always occupy the first two image slots, ahead of optional references.
 */
const PRIMARY_IMAGE_COUNT = 2;

/**
 * Opening of every provider prompt, naming the scene as the image to edit and the
 * person as the identity reference.
 */
const PROMPT_PREAMBLE = 'Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n';

/**
 * Prompt line telling the model what to use from the optional reference at the given
 * position; optional references follow the scene and person, so they start at image 3.
 */
const referenceLine = (reference: OptionalReference, index: number) => {
  return `Use <ref_image_${index + 2}> (image ${index + 3}) for ${reference.key}: ${reference.purpose}.`;
};

/**
 * Prompt lines that tell the model what to use from each optional reference, or nothing
 * when the draft has none.
 */
const referenceSection = (references: readonly OptionalReference[]) => {
  if (references.length === 0) {
    return '';
  }

  const lines = references.map(referenceLine);

  return `${lines.join('\n')}\n\n`;
};

/**
 * One validated layout row that renders as a single edit instruction.
 */
class ReplacementRegion {
  readonly #row: LayoutRow;

  /**
   * Snapshots the row so later changes to the input cannot alter the region.
   */
  constructor(row: LayoutRow) {
    this.#row = immutableSnapshot(row);
    Object.freeze(this);
  }

  /**
   * Edit instruction for this row: remove, create or place the element in its target box.
   */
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

  /**
   * Deep copy of the row, used when the layout is embedded in the prompt.
   */
  toJSON() {
    return structuredClone(this.#row);
  }
}

/**
 * A validated prompt and layout that render into the final provider prompt.
 */
export class ReplacementLayout {
  readonly caption: string;
  readonly references: readonly OptionalReference[];
  readonly rows: readonly ReplacementRegion[];

  /**
   * Freezes the validated caption, references and rows.
   */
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

  /**
   * Validates a draft's prompt, reference purposes and layout rows against the number of
   * attached images and builds the layout.
   */
  static make({ boxes, prompt, references = [] }: Pick<CompositionRecord, 'boxes' | 'prompt' | 'references'>) {
    return Result.gen(function* () {
      const imageCount = PRIMARY_IMAGE_COUNT + references.length;
      const caption = yield* requirePrompt(prompt, imageCount);

      for (const reference of references) {
        yield* requirePromptReferences(reference.purpose, imageCount);
      }

      const rows = yield* requireLayoutRows(boxes, imageCount);

      return new ReplacementLayout(caption, references, rows);
    });
  }

  /**
   * Renders the provider prompt: preamble, reference uses, caption, edit instructions and
   * the layout rows as JSON.
   */
  toPrompt() {
    const actions = this.rows
      .map((region) => {
        return region.instruction();
      })
      .join(' ');

    return `${PROMPT_PREAMBLE}${referenceSection(this.references)}${this.caption}\n\n${actions}\n${JSON.stringify(this.rows)}`;
  }
}
