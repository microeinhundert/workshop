import { Array, Result, Schema } from 'effect';

import { requireLayoutRows, requirePrompt } from '@/features/drafts/model/layout-guards';
import { requirePromptReferences } from '@/features/drafts/model/reference-guards';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import { ValidationError } from '@/shared/model/domain-errors';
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
 * Serializes the validated layout rows to the JSON text embedded in the prompt.
 */
const encodeLayoutRows = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown));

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
  return Array.match(references, {
    onEmpty: () => {
      return '';
    },
    onNonEmpty: (attached) => {
      return `${Array.join(Array.map(attached, referenceLine), '\n')}\n\n`;
    },
  });
};

/**
 * Serializes layout rows for the prompt, failing when they cannot be represented as JSON.
 */
const requireLayoutJson = (rows: readonly LayoutRow[]) => {
  return Result.mapError(encodeLayoutRows(rows), () => {
    return new ValidationError({ message: 'Save 1–64 measured bounding-box rows before generating' });
  });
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

    if (from === null) {
      return `Create ${tag} in its target box: ${desc}.`;
    }

    if (targetBox === null) {
      return `Remove ${tag} from <${from}> and restore the scene behind it.`;
    }

    return `Place ${tag} from <${from}> in its target box: ${desc}.`;
  }
}

/**
 * The validated parts a replacement layout is built from.
 */
interface ValidatedLayout {
  caption: string;
  layoutJson: string;
  references: readonly OptionalReference[];
  rows: LayoutRow[];
}

/**
 * A validated prompt and layout that render into the final provider prompt.
 */
export class ReplacementLayout {
  readonly caption: string;
  readonly layoutJson: string;
  readonly references: readonly OptionalReference[];
  readonly rows: readonly ReplacementRegion[];

  /**
   * Freezes the validated caption, references and rows.
   */
  private constructor({ caption, layoutJson, references, rows }: ValidatedLayout) {
    this.caption = caption;
    this.layoutJson = layoutJson;
    this.references = immutableSnapshot(references);
    this.rows = Object.freeze(
      Array.map(rows, (row) => {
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
      const imageCount = PRIMARY_IMAGE_COUNT + Array.length(references);
      const caption = yield* requirePrompt(prompt, imageCount);

      yield* Result.all(
        Array.map(references, (reference) => {
          return requirePromptReferences(reference.purpose, imageCount);
        }),
      );

      const rows = yield* requireLayoutRows(boxes, imageCount);
      const layoutJson = yield* requireLayoutJson(rows);

      return new ReplacementLayout({ caption, layoutJson, references, rows });
    });
  }

  /**
   * Renders the provider prompt: preamble, reference uses, caption, edit instructions and
   * the layout rows as JSON.
   */
  toPrompt() {
    const actions = Array.map(this.rows, (region) => {
      return region.instruction();
    });

    return `${PROMPT_PREAMBLE}${referenceSection(this.references)}${this.caption}\n\n${Array.join(actions, ' ')}\n${this.layoutJson}`;
  }
}
