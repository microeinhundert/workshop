import { Array, type DateTime, Predicate, Result, Schema, String, Struct } from 'effect';

import { type Choices, ChoicesSchema, requireChoices } from '@/features/drafts/model/composition-choices';
import { type Outfit, OutfitSchema, requireOutfits } from '@/features/drafts/model/composition-outfits';
import { requirePrompt } from '@/features/drafts/model/composition-prompt';
import { type GenerationInput, type ParentRef, ParentSchema } from '@/features/drafts/model/generation-input';
import { type ImageRole, requireImageRole } from '@/features/drafts/model/image-role';
import { type LayoutRow, LayoutRowSchema, requireLayoutRows } from '@/features/drafts/model/layout-rows';
import { type OptionalReference, OptionalReferenceSchema, type ReferenceImages, referenceImagesOf } from '@/features/drafts/model/reference-images';
import { requireReplacementLayout } from '@/features/drafts/model/replacement-layout';
import { DEFAULT_RESOLUTION, type Resolution, ResolutionSchema } from '@/features/drafts/model/resolution';
import { replaceFields } from '@/shared/lib/schema-fields';
import { ValidationError } from '@/shared/model/domain-errors';
import { type Identifier, IdentifierSchema } from '@/shared/model/identity';
import { type ImageReference, ImageReferenceSchema } from '@/shared/model/images';

/**
 * Longest follow-up edit instruction accepted when branching a draft.
 */
const MAX_EDIT_INSTRUCTION_LENGTH = 20_000;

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
  resolution: ResolutionSchema,
  revision_instruction: Schema.optional(Schema.String),
  revision_pending: Schema.Boolean,
  scene: Schema.optional(ImageReferenceSchema),
  updated: Schema.DateTimeUtcFromString,
};

/**
 * The stored fields of a draft.
 */
type CompositionFields = Schema.Struct.Type<typeof COMPOSITION_FIELDS>;

/**
 * Prompt, layout and setting changes a user may request for a draft: any of its prompt, layout and setting fields.
 */
export const CompositionChangesSchema = Schema.Struct(Struct.pick(COMPOSITION_FIELDS, ['boxes', 'choices', 'outfits', 'prompt', 'resolution'])).mapFields(Struct.map(Schema.optionalKey));

/**
 * Prompt, layout and setting changes a user may request for a draft.
 */
export type CompositionChanges = typeof CompositionChangesSchema.Type;

/**
 * What a follow-up draft branches from: the completed generation, its saved input and the edit instruction.
 */
interface BranchInput {
  readonly id: Identifier;
  readonly instruction: string;
  readonly now: DateTime.Utc;
  readonly parent: ParentRef;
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
 * Validates a follow-up edit instruction and returns it trimmed.
 */
const requireEditInstruction = (instruction: string): Result.Result<string, ValidationError> => {
  const trimmed = String.trim(instruction);

  if (String.isEmpty(trimmed) || String.length(instruction) > MAX_EDIT_INSTRUCTION_LENGTH) {
    return Result.fail(ValidationError.make({ message: 'Provide the follow-up edit instruction' }));
  }

  return Result.succeed(trimmed);
};

/**
 * Fails while a draft still needs its prompt revised after its references changed.
 */
const requireRevisedPrompt = (pending: boolean): Result.Result<void, ValidationError> => {
  if (pending) {
    return Result.fail(ValidationError.make({ message: 'Save the complete revised composition prompt before generating this fresh version' }));
  }

  return Result.void;
};

/**
 * Applies a requested output resolution to the draft.
 */
const reviseResolution = (draft: CompositionFields, resolution: Resolution | undefined): CompositionFields => {
  if (resolution === undefined) {
    return draft;
  }

  return { ...draft, resolution };
};

/**
 * Applies requested layout boxes to the draft, validated against its numbered images.
 */
const reviseBoxes = (draft: CompositionFields, boxes: readonly LayoutRow[] | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (boxes === undefined) {
      return draft;
    }

    return { ...draft, boxes: yield* requireLayoutRows(boxes, images) };
  });
};

/**
 * Applies a requested prompt to the draft, validated against its numbered images.
 * Saving a prompt also completes a pending revision.
 */
const revisePrompt = (draft: CompositionFields, prompt: string | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (prompt === undefined) {
      return draft;
    }

    const validated = yield* requirePrompt(prompt, images);

    return { ...draft, prompt: validated, revision_pending: false };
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

    return { ...draft, outfits: yield* requireOutfits(outfits) };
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
        parent,
        revision_instruction: yield* requireEditInstruction(instruction),
        revision_pending: true,
        updated: now,
      });
    });
  }

  /**
   * Starts an empty draft with the default replace-mode choices.
   */
  static create(id: Identifier, now: DateTime.Utc) {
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
      const entry = { ...image, key, purpose: yield* this.referenceImages.requireNewReference(key, purpose) };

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
      const { boxes, choices, outfits, parent, prompt, references, resolution } = this;
      const snapshot: GenerationInput = { boxes, choices, outfits, parent, person, prompt, references, resolution, scene };

      return { prompt: layout.toPrompt(), snapshot };
    });
  }

  /**
   * Records the request id of the generation submitted from this draft.
   */
  markSubmitted(requestId: string, now: DateTime.Utc) {
    return replaceFields(Composition, this, { lastJob: requestId, updated: now });
  }

  /**
   * Removes an optional reference. Image numbers shift, so the layout is cleared and the prompt must be
   * revised.
   */
  removeReference(key: string) {
    return Result.gen(this, function* () {
      yield* this.referenceImages.requireAttached(key);

      const references = Array.filter(this.references, Predicate.not(hasKey(key)));

      return replaceFields(Composition, this, { boxes: [], references, revision_pending: true });
    });
  }

  /**
   * Applies validated prompt, layout and setting changes; nothing changes when any of them is invalid.
   */
  revise(changes: CompositionChanges) {
    return Result.gen(this, function* () {
      const withBoxes = yield* reviseBoxes(reviseResolution(this, changes.resolution), changes.boxes, this.referenceImages);
      const withPrompt = yield* revisePrompt(withBoxes, changes.prompt, this.referenceImages);
      const withChoices = yield* reviseChoices(withPrompt, changes.choices);

      return replaceFields(Composition, this, yield* reviseOutfits(withChoices, changes.outfits));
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
  touch(now: DateTime.Utc) {
    return replaceFields(Composition, this, { updated: now });
  }

  /**
   * Checks, before any image is downloaded, that the role is valid and, for an optional reference, that its key
   * and purpose are valid and the draft has room for it.
   */
  validateAttachment(role: string, key: string, purpose: string) {
    return Result.gen(this, function* () {
      yield* requireImageRole(role);

      if (role === 'reference') {
        yield* this.referenceImages.requireNewReference(key, purpose);
      }
    });
  }
}
