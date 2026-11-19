import { Array, Function, Result, Schema } from 'effect';

import { requirePrompt } from '@/features/drafts/model/composition-prompt';
import { type LayoutRow, LayoutRowSchema, requireLayoutRows } from '@/features/drafts/model/layout-rows';
import { type ImageSlot, ReferenceImages } from '@/features/drafts/model/reference-images';
import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Serializes the validated layout rows to the JSON text embedded in the prompt.
 */
const encodeLayoutRows = Schema.encodeResult(Schema.fromJsonString(Schema.Array(LayoutRowSchema)));

/**
 * How the prompt cites a numbered image, by tag and by number.
 */
const cite = ({ image_number: imageNumber, tag }: ImageSlot) => {
  return `<${tag}> (image ${imageNumber})`;
};

/**
 * What the model does with each primary image: edit the scene, keep the person's identity.
 */
const PRIMARY_INSTRUCTIONS = {
  person: (citation: string) => {
    return `Use ${citation} as the identity reference for the edited person.`;
  },
  scene: (citation: string) => {
    return `Edit ${citation} directly.`;
  },
};

/**
 * How the model uses each primary image, scene first.
 */
const PRIMARY_IMAGE_USES = Array.map(ReferenceImages.primarySlots(), (slot) => {
  return PRIMARY_INSTRUCTIONS[slot.role](cite(slot));
});

/**
 * Opening of every provider prompt, naming the scene as the image to edit and the person as the identity reference.
 */
const PREAMBLE = `${Array.join(PRIMARY_IMAGE_USES, ' ')}\n\n`;

/**
 * Prompt lines that tell the model what to use from each optional reference, or nothing when the draft has none.
 */
const referenceSection = (images: ReferenceImages) => {
  return Array.match(images.optionalSlots(), {
    onEmpty: Function.constant(''),
    onNonEmpty: (slots) => {
      const lines = Array.map(slots, (slot) => {
        return `Use ${cite(slot)} for ${slot.reference.key}: ${slot.reference.purpose}.`;
      });

      return `${Array.join(lines, '\n')}\n\n`;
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
class ReplacementLayout extends Schema.Class<ReplacementLayout, { readonly brand: unique symbol }>('ReplacementLayout')({
  caption: Schema.String,
  images: ReferenceImages,
  layout_json: Schema.String,
  rows: Schema.Array(LayoutRowSchema),
}) {
  /**
   * Renders the provider prompt: preamble, reference uses, caption, edit instructions and the layout rows as
   * JSON.
   */
  toPrompt() {
    const actions = Array.map(this.rows, regionInstruction);

    return `${PREAMBLE}${referenceSection(this.images)}${this.caption}\n\n${Array.join(actions, ' ')}\n${this.layout_json}`;
  }
}

/**
 * The parts of a draft a replacement layout is built from.
 */
interface LayoutSource {
  readonly boxes: readonly LayoutRow[];
  readonly prompt: string;
  readonly referenceImages: ReferenceImages;
}

/**
 * Validates a draft's prompt, reference purposes and layout rows against its numbered images and builds the layout.
 */
export const requireReplacementLayout = ({ boxes, prompt, referenceImages: images }: LayoutSource) => {
  return Result.gen(function* () {
    const caption = yield* requirePrompt(prompt, images);

    yield* Result.all(
      Array.map(images.references, (reference) => {
        return images.requireCitations(reference.purpose);
      }),
    );

    const rows = yield* requireLayoutRows(boxes, images);
    const layoutJson = yield* requireLayoutJson(rows);

    return ReplacementLayout.make({ caption, images, layout_json: layoutJson, rows });
  });
};
