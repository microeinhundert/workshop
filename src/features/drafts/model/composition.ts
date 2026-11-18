import { Array, Predicate, Result, Schema, String } from 'effect';

import { requireChoices, requireEditInstruction, requireOutfits, requireRevisedPrompt } from '@/features/drafts/model/guards';
import { requireReplacementLayout } from '@/features/drafts/model/layout';
import { requireLayoutRows, requirePrompt } from '@/features/drafts/model/layout-guards';
import { requireReferenceCapacity, requireReferenceExists, requireReferenceKey, requireReferencePurpose } from '@/features/drafts/model/reference-guards';
import { referenceImagesOf } from '@/features/drafts/model/reference-images';
import { DEFAULT_RESOLUTION, requireResolution } from '@/features/drafts/model/resolution';
import { replaceFields } from '@/shared/lib/schema-fields';
import { type GenerationRef, type Identifier, IdentifierSchema } from '@/shared/model/identity';
import {
  type Choices,
  ChoicesSchema,
  type GenerationInput,
  type ImageReference,
  ImageReferenceSchema,
  type ImageRole,
  type LayoutRow,
  LayoutRowSchema,
  type OptionalReference,
  OptionalReferenceSchema,
  type Outfit,
  OutfitSchema,
  ParentSchema,
} from '@/shared/model/schemas';

/**
 * Scene and person always occupy the first two image slots, ahead of optional references.
 */
const PRIMARY_IMAGE_COUNT = 2;

/**
 * Outfit titles are clipped to this length instead of being rejected.
 */
const MAX_OUTFIT_TITLE_LENGTH = 100;

/**
 * Outfit descriptions are clipped to this length instead of being rejected.
 */
const MAX_OUTFIT_DESCRIPTION_LENGTH = 1000;

/**
 * The fields of a draft, as stored.
 */
const COMPOSITION_FIELDS = {
  boxes: Schema.Array(LayoutRowSchema),
  choices: ChoicesSchema,
  id: IdentifierSchema,
  lastJob: Schema.optional(Schema.String),
  outfits: Schema.Array(OutfitSchema),
  parent: Schema.NullOr(ParentSchema),
  person: Schema.optional(ImageReferenceSchema),
  prompt: Schema.String,
  references: Schema.Array(OptionalReferenceSchema),
  resolution: Schema.String,
  revision_instruction: Schema.optional(Schema.String),
  revision_pending: Schema.Boolean,
  scene: Schema.optional(ImageReferenceSchema),
  updated: Schema.String,
};

/**
 * The stored fields of a draft.
 */
type CompositionFields = Schema.Struct.Type<typeof COMPOSITION_FIELDS>;

/**
 * Prompt, layout and setting changes a user may request for a draft.
 */
export type CompositionChanges = Partial<Pick<CompositionFields, 'boxes' | 'choices' | 'outfits' | 'prompt' | 'resolution'>>;

/**
 * What a follow-up draft branches from: the completed generation, its saved input and the edit instruction.
 */
interface BranchInput {
  readonly id: Identifier;
  readonly instruction: string;
  readonly now: string;
  readonly parent: GenerationRef;
  readonly source: GenerationInput;
}

/**
 * Predicate matching the optional reference stored under the given key.
 */
const hasKey = (key: string) => {
  return (reference: OptionalReference) => {
    return reference.key === key;
  };
};

/**
 * Adds an optional reference, or replaces the one with the same key in place so the
 * reference keeps its image number.
 */
const upsertReference = (references: readonly OptionalReference[], entry: OptionalReference): readonly OptionalReference[] => {
  if (!Array.some(references, hasKey(entry.key))) {
    return Array.append(references, entry);
  }

  return Array.map(references, (reference) => {
    if (reference.key === entry.key) {
      return entry;
    }

    return reference;
  });
};

/**
 * Cuts text to the given length.
 */
const clipText = (value: string, maxLength: number) => {
  return String.takeLeft(value, maxLength);
};

/**
 * Clips an outfit's title and description to their storage limits.
 */
const clipOutfit = (outfit: Outfit): Outfit => {
  return {
    description: clipText(outfit.description, MAX_OUTFIT_DESCRIPTION_LENGTH),
    title: clipText(outfit.title, MAX_OUTFIT_TITLE_LENGTH),
  };
};

/**
 * Applies a requested output resolution to the draft after validating it.
 */
const reviseResolution = (draft: CompositionFields, changes: CompositionChanges) => {
  return Result.gen(function* () {
    if (changes.resolution === undefined) {
      return draft;
    }

    return { ...draft, resolution: yield* requireResolution(changes.resolution) };
  });
};

/**
 * Applies requested layout boxes to the draft, validated against the number of attached images.
 */
const reviseBoxes = (draft: CompositionFields, boxes: readonly LayoutRow[] | undefined, imageCount: number) => {
  return Result.gen(function* () {
    if (boxes === undefined) {
      return draft;
    }

    return { ...draft, boxes: yield* requireLayoutRows(boxes, imageCount) };
  });
};

/**
 * Applies a requested prompt to the draft, validated against the number of attached images.
 * Saving a prompt also completes a pending revision.
 */
const revisePrompt = (draft: CompositionFields, prompt: string | undefined, imageCount: number) => {
  return Result.gen(function* () {
    if (prompt === undefined) {
      return draft;
    }

    const validated = yield* requirePrompt(prompt, imageCount);

    return { ...draft, prompt: validated, revision_pending: false };
  });
};

/**
 * Applies requested layout boxes and prompt to the draft, validated against the
 * number of attached images.
 */
const reviseLayout = (draft: CompositionFields, changes: CompositionChanges) => {
  return Result.gen(function* () {
    const imageCount = PRIMARY_IMAGE_COUNT + Array.length(draft.references);
    const withBoxes = yield* reviseBoxes(draft, changes.boxes, imageCount);

    return yield* revisePrompt(withBoxes, changes.prompt, imageCount);
  });
};

/**
 * Applies requested styling choices to the draft.
 */
const reviseChoices = (draft: CompositionFields, choices: Choices | undefined) => {
  return Result.gen(function* () {
    if (choices === undefined) {
      return draft;
    }

    return { ...draft, choices: yield* requireChoices(choices) };
  });
};

/**
 * Applies requested outfits to the draft, clipping outfit text to its storage limits.
 */
const reviseOutfits = (draft: CompositionFields, outfits: readonly Outfit[] | undefined) => {
  return Result.gen(function* () {
    if (outfits === undefined) {
      return draft;
    }

    yield* requireOutfits(outfits);

    return { ...draft, outfits: Array.map(outfits, clipOutfit) };
  });
};

/**
 * Applies requested styling choices and outfits to the draft.
 */
const reviseStyling = (draft: CompositionFields, changes: CompositionChanges) => {
  return Result.gen(function* () {
    const withChoices = yield* reviseChoices(draft, changes.choices);

    return yield* reviseOutfits(withChoices, changes.outfits);
  });
};

/**
 * A user's composition draft: the scene, person and optional reference images plus the prompt and layout
 * that turn them into a generation request. Every change returns a new draft.
 */
export class Composition extends Schema.Class<Composition, { readonly brand: unique symbol }>('Composition')(COMPOSITION_FIELDS) {
  /**
   * The draft's attached images in generation order.
   */
  get referenceImages() {
    return referenceImagesOf(this);
  }

  /**
   * Creates a new draft that revises a completed generation, copying its saved input and requiring a fresh
   * prompt before it can generate.
   */
  static branch({ id, instruction, now, parent, source }: BranchInput) {
    return Result.gen(function* () {
      return Composition.make({
        ...source,
        id,
        parent: parent.toJSON(),
        resolution: yield* requireResolution(source.resolution),
        revision_instruction: yield* requireEditInstruction(instruction),
        revision_pending: true,
        updated: now,
      });
    });
  }

  /**
   * Starts an empty draft with the default replace-mode choices.
   */
  static create(id: Identifier, now: string) {
    return Composition.make({
      boxes: [],
      choices: { clothing: 'reference', mode: 'replace', pose: 'scene' },
      id,
      outfits: [],
      parent: null,
      prompt: '',
      references: [],
      resolution: DEFAULT_RESOLUTION,
      revision_pending: false,
      updated: now,
    });
  }

  /**
   * Places a scene or person image. A new primary image invalidates the layout, outfits and prompt written
   * for the previous one, so they are cleared.
   */
  attach(role: Exclude<ImageRole, 'reference'>, image: ImageReference) {
    return replaceFields(Composition, this, { boxes: [], outfits: [], prompt: '', [role]: image });
  }

  /**
   * Attaches or replaces an optional reference image. The prompt must be revised to cite it, so the draft is
   * marked as having a pending revision.
   */
  attachReference(key: string, purpose: string, image: ImageReference) {
    return Result.gen(this, function* () {
      yield* this.validateReferenceAttachment(key, purpose);
      const entry = { ...image, key, purpose: yield* requireReferencePurpose(purpose) };

      return replaceFields(Composition, this, { references: upsertReference(this.references, entry), revision_pending: true });
    });
  }

  /**
   * Validates the draft as ready to generate and returns the provider prompt together with the snapshot of
   * inputs stored on the generation.
   */
  generationInput() {
    return Result.gen(this, function* () {
      yield* requireRevisedPrompt(this.revision_pending);
      const { person, scene } = yield* this.referenceImages.requirePair();
      const layout = yield* requireReplacementLayout(this);
      const resolution = yield* requireResolution(this.resolution);
      const { boxes, choices, outfits, parent, prompt, references } = this;
      const snapshot: GenerationInput = { boxes, choices, outfits, parent, person, prompt, references, resolution, scene };

      return { prompt: layout.toPrompt(), snapshot };
    });
  }

  /**
   * Records the request id of the generation submitted from this draft.
   */
  markSubmitted(requestId: string, now: string) {
    return replaceFields(Composition, this, { lastJob: requestId, updated: now });
  }

  /**
   * Removes an optional reference. Image numbers shift, so the layout is cleared and the prompt must be
   * revised.
   */
  removeReference(key: string) {
    return Result.gen(this, function* () {
      yield* requireReferenceKey(key);
      yield* requireReferenceExists(this.references, key);

      const references = Array.filter(this.references, (reference) => {
        return reference.key !== key;
      });

      return replaceFields(Composition, this, { boxes: [], references, revision_pending: true });
    });
  }

  /**
   * Applies validated prompt, layout and setting changes; nothing changes when any of them is invalid.
   */
  revise(changes: CompositionChanges) {
    return Result.gen(this, function* () {
      const withResolution = yield* reviseResolution(this, changes);
      const withLayout = yield* reviseLayout(withResolution, changes);

      return replaceFields(Composition, this, yield* reviseStyling(withLayout, changes));
    });
  }

  /**
   * Compact listing entry for the drafts overview.
   */
  summary() {
    return {
      hasPerson: Predicate.isNotUndefined(this.person),
      hasScene: Predicate.isNotUndefined(this.scene),
      id: this.id,
      updated: this.updated,
    };
  }

  /**
   * The draft with an updated last-modified timestamp.
   */
  touch(now: string) {
    return replaceFields(Composition, this, { updated: now });
  }

  /**
   * Checks that an optional reference key and purpose are valid and that the draft has room for another
   * reference, before any image is downloaded.
   */
  validateReferenceAttachment(key: string, purpose: string) {
    return Result.gen(this, function* () {
      yield* requireReferenceKey(key);
      yield* requireReferencePurpose(purpose);
      yield* requireReferenceCapacity(this.references, key);
    });
  }
}
