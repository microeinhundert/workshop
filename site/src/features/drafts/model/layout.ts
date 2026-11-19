import { Array, Function, HashSet, Number, Option, Predicate, Result, Schema, String } from 'effect';

import { type ImageSlot, ReferenceImages } from '@/features/drafts/model/reference-images';
import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Shortest prompt accepted; shorter text cannot describe a complete composition.
 */
const MIN_PROMPT_LENGTH = 30;

/**
 * Longest prompt accepted, which keeps the provider request within its limits.
 */
const MAX_PROMPT_LENGTH = 30_000;

/**
 * Most layout rows a single generation may carry.
 */
const MAX_ROWS = 64;

/**
 * Longest description a single layout row may carry.
 */
const MAX_DESCRIPTION_LENGTH = 4000;

/**
 * Box coordinates are integers on a square grid of this size, independent of the image
 * resolution.
 */
const GRID_SIZE = 1000;

/**
 * Element ids are lowercase words ending in a numeric suffix such as `jacket_1`.
 */
const ELEMENT_ID_PATTERN = /^[a-z][a-z0-9_]*_[0-9]+$/u;

/**
 * Matches `@name` mentions, which the provider does not understand; images are cited by
 * number instead.
 */
const MENTION_PATTERN = /@[A-Za-z_][\w-]*/u;

/**
 * Bounding box of a layout row as a tuple of four numbers.
 */
const BoundingBoxSchema = Schema.Tuple([Schema.Finite, Schema.Finite, Schema.Finite, Schema.Finite]);

/**
 * Bounding box of a layout row as a tuple of four numbers.
 */
type BoundingBox = typeof BoundingBoxSchema.Type;

/**
 * One row of a composition's layout: what to place, from which image and where.
 */
export const LayoutRowSchema = Schema.Struct({
  desc: Schema.String,
  from: Schema.NullOr(Schema.String),
  id: Schema.String,
  src_bbox: Schema.NullOr(BoundingBoxSchema),
  tgt_bbox: Schema.NullOr(BoundingBoxSchema),
});

/**
 * One row of a composition's layout: what to place, from which image and where.
 */
export type LayoutRow = typeof LayoutRowSchema.Type;

/**
 * Fails with a ValidationError carrying the given message.
 */
const invalid = (message: string) => {
  return Result.fail(ValidationError.make({ message }));
};

/**
 * Fails with the given message unless the condition holds.
 */
const check = (isValid: boolean, message: string): Result.Result<void, ValidationError> => {
  if (!isValid) {
    return invalid(message);
  }

  return Result.void;
};

/**
 * Whether a value is an integer coordinate on the layout grid.
 */
const isGridCoordinate = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: GRID_SIZE, minimum: 0 })));

/**
 * Compares two optional boxes coordinate by coordinate; two missing boxes are equal.
 */
const OPTIONAL_BOX_EQUIVALENCE = Option.makeEquivalence(Array.makeEquivalence(Number.Equivalence));

/**
 * Whether a box is `[top, left, bottom, right]` on the grid with a positive area.
 */
const isValidBox = (box: BoundingBox) => {
  const [top, left, bottom, right] = box;

  return Array.every(box, isGridCoordinate) && top < bottom && left < right;
};

/**
 * Whether a row id is well formed, not an image tag and not used by an earlier row.
 */
const isFreshElementId = (id: string, seenIds: HashSet.HashSet<string>) => {
  return ELEMENT_ID_PATTERN.test(id) && !ReferenceImages.isReservedName(id) && !HashSet.has(seenIds, id);
};

/**
 * Whether a row description is non-blank and within the length limit.
 */
const isConcreteDescription = (description: string) => {
  return String.isNonEmpty(String.trim(description)) && String.length(description) <= MAX_DESCRIPTION_LENGTH;
};

/**
 * Whether a row's source is null (a new element) or the tag of an attached image.
 */
const isAttachedSource = (from: null | string, images: ReferenceImages) => {
  return Predicate.isNull(from) || images.isImageTag(from);
};

/**
 * Checks that new elements have only a target box and that elements taken from a
 * reference have a source box.
 */
const requireBoxPresence = (row: LayoutRow) => {
  if (row.from === null && (row.src_bbox !== null || row.tgt_bbox === null)) {
    return invalid('New rows require null source and a target box');
  }

  if (row.from !== null && row.src_bbox === null) {
    return invalid('Reference rows need a source box');
  }

  return Result.void;
};

/**
 * Validates a box when one is present.
 */
const requireOptionalBox = (box: BoundingBox | null) => {
  if (box === null) {
    return Result.void;
  }

  return check(isValidBox(box), 'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area');
};

/**
 * Rejects rows that copy a region of the scene onto itself, because preservation boxes
 * confuse the model and are disabled.
 */
const requireChangedRegion = (row: LayoutRow, images: ReferenceImages) => {
  const isPreservation = images.isSceneTag(row.from) && OPTIONAL_BOX_EQUIVALENCE(Option.fromNullOr(row.src_bbox), Option.fromNullOr(row.tgt_bbox));

  return check(!isPreservation, 'Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.');
};

/**
 * Validates one layout row against the attached images and the ids of earlier rows.
 */
const requireRow = (row: LayoutRow, images: ReferenceImages, seenIds: HashSet.HashSet<string>) => {
  return Result.gen(function* () {
    yield* check(isFreshElementId(row.id, seenIds), 'Use unique lowercase element IDs ending in _1, _2, etc.');
    yield* check(isConcreteDescription(row.desc), 'Each box needs a concrete description');
    yield* check(isAttachedSource(row.from, images), 'Box references must match an attached image in the draft reference_map');
    yield* images.requireCitations(row.desc);
    yield* requireBoxPresence(row);
    yield* requireOptionalBox(row.src_bbox);
    yield* requireOptionalBox(row.tgt_bbox);
    yield* requireChangedRegion(row, images);
  });
};

/**
 * Whether a prompt has a complete composition's length.
 */
const hasPromptLength = (value: string) => {
  return String.length(String.trim(value)) >= MIN_PROMPT_LENGTH && String.length(value) <= MAX_PROMPT_LENGTH;
};

/**
 * Validates a composition prompt and returns it, checking its length, rejecting
 * `@mentions` and ensuring it cites only the numbered images.
 */
export const requirePrompt = (value: string | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(value) || !hasPromptLength(value)) {
      return yield* invalid('Provide a complete composition prompt');
    }

    if (MENTION_PATTERN.test(value)) {
      return yield* invalid('Use image 1 for the scene and image 2 for the person');
    }

    yield* images.requireCitations(value);

    return value;
  });
};

/**
 * Validates every layout row in order, each against the ids of the rows before it.
 */
const requireRowsInOrder = (rows: readonly LayoutRow[], images: ReferenceImages) => {
  const noIds: Result.Result<HashSet.HashSet<string>, ValidationError> = Result.succeed(HashSet.empty());

  return Array.reduce(rows, noIds, (seenIds, row) => {
    return Result.flatMap(seenIds, (ids) => {
      return Result.map(requireRow(row, images, ids), () => {
        return HashSet.add(ids, row.id);
      });
    });
  });
};

/**
 * Validates every layout row in order against the numbered images and returns the rows.
 */
export const requireLayoutRows = (rows: readonly LayoutRow[] | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(rows) || !Array.isReadonlyArrayNonEmpty(rows) || Array.length(rows) > MAX_ROWS) {
      return yield* invalid('Save 1–64 measured bounding-box rows before generating');
    }

    yield* requireRowsInOrder(rows, images);

    return rows;
  });
};

/**
 * Serializes the validated layout rows to the JSON text embedded in the prompt.
 */
const encodeLayoutRows = Schema.encodeResult(Schema.fromJsonString(Schema.Array(LayoutRowSchema)));

/**
 * How the prompt cites a numbered image, by tag and by number.
 */
const cite = ({ imageNumber, tag }: ImageSlot) => {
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
  layoutJson: Schema.String,
  rows: Schema.Array(LayoutRowSchema),
}) {
  /**
   * Renders the provider prompt: preamble, reference uses, caption, edit instructions and the layout rows as
   * JSON.
   */
  toPrompt() {
    const actions = Array.map(this.rows, regionInstruction);

    return `${PREAMBLE}${referenceSection(this.images)}${this.caption}\n\n${Array.join(actions, ' ')}\n${this.layoutJson}`;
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

    return ReplacementLayout.make({ caption, images, layoutJson, rows });
  });
};
