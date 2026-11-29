import { LookupTable } from '@studio/effect-kit';
import { Array, Function, Match, type Option, Predicate, Result, Schema } from 'effect';

import type { BoundingBox } from '#src/features/drafts/model/bounding-box.ts';
import { requirePrompt } from '#src/features/drafts/model/composition-prompt.ts';
import { replacementFaceBox } from '#src/features/drafts/model/face-box.ts';
import { encodeFluxPromptLayout } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { type LayoutRow, LayoutRowSchema, requireLayoutRows } from '#src/features/drafts/model/layout-rows.ts';
import { type ImageSlot, ReferenceImages } from '#src/features/drafts/model/reference-images.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * How the prompt cites a numbered image, by tag and by number.
 */
const cite = ({ imageNumber, tag }: ImageSlot) => {
  return `<${tag}> (image ${imageNumber})`;
};

/**
 * What the model does with each primary image: edit the scene, keep the person's identity.
 */
const PRIMARY_INSTRUCTIONS = LookupTable.make({
  person: (citation: string) => {
    return `Use ${citation} as the identity reference for the edited person.`;
  },
  scene: (citation: string) => {
    return `Edit ${citation} directly.`;
  },
});

/**
 * How the model uses each primary image, scene first.
 */
const PRIMARY_IMAGE_USES = Array.map(ReferenceImages.primarySlots(), (slot) => {
  return LookupTable.get(PRIMARY_INSTRUCTIONS, slot.role)(cite(slot));
});

/**
 * Opening of every provider prompt, naming the scene as the image to edit and the person as the identity reference.
 */
const PREAMBLE = `${Array.join(PRIMARY_IMAGE_USES, ' ')}\n\n`;

/**
 * What the model learns about each primary image when the scene person's face was blurred before submission.
 */
const BLURRED_FACE_NOTES = LookupTable.make({
  person: (citation: string) => {
    return `their face and identity come from ${citation}.`;
  },
  scene: (citation: string) => {
    return `The blurred face in ${citation} belongs to the person being replaced;`;
  },
});

/**
 * The line that follows the preamble when the scene was sent with the replaced person's face blurred.
 */
const BLURRED_FACE_LINE = `${Array.join(
  Array.map(ReferenceImages.primarySlots(), (slot) => {
    return LookupTable.get(BLURRED_FACE_NOTES, slot.role)(cite(slot));
  }),
  ' ',
)}\n\n`;

/**
 * Whether the scene reaches the provider with the replaced person's face blurred or as stored.
 */
export type SceneFace = 'blurred' | 'visible';

/**
 * The prompt lines that describe the scene's face: the blurred-face line, or nothing for a scene sent as stored.
 */
const sceneFaceSection = (sceneFace: SceneFace) => {
  return Match.value(sceneFace).pipe(Match.when('blurred', Function.constant(BLURRED_FACE_LINE)), Match.when('visible', Function.constant('')), Match.exhaustive);
};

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
 * Serializes layout rows for the prompt in the FLUX layout format, failing when they cannot be represented as JSON.
 */
const requireLayoutJson = (rows: readonly LayoutRow[]) => {
  return Result.mapError(encodeFluxPromptLayout(rows), () => {
    return ValidationError.make({
      message: 'Save 1–64 measured bounding-box rows before generating',
    });
  });
};

/**
 * Edit instruction for one layout row: remove, create or place the element in its target box.
 */
const regionInstruction = ({ desc, from, id, tgtBbox: targetBox }: LayoutRow) => {
  const tag = `<${id}>`;

  if (Predicate.isNull(from)) {
    return `Create ${tag} in its target box: ${desc}.`;
  }

  if (Predicate.isNull(targetBox)) {
    return `Remove ${tag} from <${from}> and restore the scene behind it.`;
  }

  return `Place ${tag} from <${from}> in its target box: ${desc}.`;
};

/**
 * A validated prompt and layout that render into the final provider prompt.
 */
export class ReplacementLayout extends Schema.Class<
  ReplacementLayout,
  {
    readonly brand: unique symbol;
  }
>('ReplacementLayout')({
  caption: Schema.String,
  images: ReferenceImages,
  layoutJson: Schema.String,
  rows: Schema.Array(LayoutRowSchema),
}) {
  /**
   * The face box of the scene person the layout replaces, when its replacement row records one.
   */
  get faceBox(): Option.Option<BoundingBox> {
    return replacementFaceBox(this.rows);
  }

  /**
   * Renders the provider prompt: preamble, the blurred-face line when the scene face was blurred, reference uses,
   * caption, edit instructions and the layout rows as JSON.
   */
  toPrompt(sceneFace: SceneFace) {
    const actions = Array.map(this.rows, regionInstruction);

    return `${PREAMBLE}${sceneFaceSection(sceneFace)}${referenceSection(this.images)}${this.caption}\n\n${Array.join(actions, ' ')}\n${this.layoutJson}`;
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

    return ReplacementLayout.make({
      caption,
      images,
      layoutJson,
      rows,
    });
  });
};
