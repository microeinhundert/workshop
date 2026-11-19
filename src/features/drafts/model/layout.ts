import { Array, Function, Result, Schema } from 'effect';

import { requireLayoutRows, requirePrompt } from '@/features/drafts/model/layout-guards';
import { requirePromptReferences } from '@/features/drafts/model/reference-guards';
import { ValidationError } from '@/shared/model/domain-errors';
import { type LayoutRow, LayoutRowSchema, type OptionalReference, OptionalReferenceSchema, type ReferenceSet } from '@/shared/model/schemas';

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
const encodeLayoutRows = Schema.encodeResult(Schema.fromJsonString(Schema.Array(LayoutRowSchema)));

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
    onEmpty: Function.constant(''),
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
    return ValidationError.make({ message: 'Save 1–64 measured bounding-box rows before generating' });
  });
};

/**
 * Edit instruction for one layout row: remove, create or place the element in its target box.
 */
const regionInstruction = ({ desc, from, id, tgt_bbox: targetBox }: LayoutRow) => {
  const tag = `<${id}>`;

  if (from === null) {
    return `Create ${tag} in its target box: ${desc}.`;
  }

  if (targetBox === null) {
    return `Remove ${tag} from <${from}> and restore the scene behind it.`;
  }

  return `Place ${tag} from <${from}> in its target box: ${desc}.`;
};

/**
 * A validated prompt and layout that render into the final provider prompt.
 */
export class ReplacementLayout extends Schema.Class<ReplacementLayout, { readonly brand: unique symbol }>('ReplacementLayout')({
  caption: Schema.String,
  layoutJson: Schema.String,
  references: Schema.Array(OptionalReferenceSchema),
  rows: Schema.Array(LayoutRowSchema),
}) {
  /**
   * Renders the provider prompt: preamble, reference uses, caption, edit instructions and the layout rows as
   * JSON.
   */
  toPrompt() {
    const actions = Array.map(this.rows, regionInstruction);

    return `${PROMPT_PREAMBLE}${referenceSection(this.references)}${this.caption}\n\n${Array.join(actions, ' ')}\n${this.layoutJson}`;
  }
}

/**
 * The parts of a draft a replacement layout is built from.
 */
type LayoutSource = Pick<ReferenceSet, 'references'> & { readonly boxes: readonly LayoutRow[]; readonly prompt: string };

/**
 * Validates a draft's prompt, reference purposes and layout rows against the number of attached images and
 * builds the layout.
 */
export const requireReplacementLayout = ({ boxes, prompt, references }: LayoutSource) => {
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

    return ReplacementLayout.make({ caption, layoutJson, references, rows });
  });
};
