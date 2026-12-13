import { Array, type DateTime, Option, Predicate, Result, Schema, String, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { type Outfit, requireOutfits } from '#src/features/drafts/model/composition-outfits.ts';
import { requirePrompt } from '#src/features/drafts/model/composition-prompt.ts';
import { type GenerationInput, GenerationInputSchema } from '#src/features/drafts/model/generation-input.ts';
import { type ImageRole, requireImageRole } from '#src/features/drafts/model/image-role.ts';
import { type LayoutRow, requireLayoutRows } from '#src/features/drafts/model/layout-rows.ts';
import { type OptionalReference, type ReferenceImages, referenceImagesOf, type ReferenceKey } from '#src/features/drafts/model/reference-images.ts';
import { requireReplacementLayout } from '#src/features/drafts/model/replacement-layout.ts';
import { DEFAULT_RESOLUTION } from '#src/features/drafts/model/resolution.ts';
import { type StageAnswers, StageAnswersSchema } from '#src/features/drafts/model/stage-answers.ts';
import { nextStage, requireStageAnswers } from '#src/features/drafts/model/stage-progress.ts';
import { awaitingOf } from '#src/features/drafts/model/stage-turn.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import type { DraftId, GenerationRef, RequestId } from '#src/shared/model/identifiers.ts';
import type { ImageReference } from '#src/shared/model/images.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Longest follow-up edit instruction accepted when branching a draft.
 */
const MAX_EDIT_INSTRUCTION_LENGTH = 20_000;

/**
 * The stored fields of a draft.
 */
type CompositionFields = Schema.Struct.Type<typeof COMPOSITION_FIELDS>;

/**
 * Answer, prompt, layout and setting changes a user may request for a draft: questionnaire answers to confirm and
 * any of its prompt, layout and setting fields.
 */
export const CompositionChangesSchema = Schema.Struct(Struct.pick(COMPOSITION_FIELDS, ['answers', 'boxes', 'held', 'outfits', 'prompt', 'resolution'])).mapFields(/* @__PURE__ */ Struct.map(Schema.optionalKey));

/**
 * Answer, prompt, layout and setting changes a user may request for a draft.
 */
export type CompositionChanges = typeof CompositionChangesSchema.Type;

/**
 * What a follow-up draft branches from: the completed generation, its saved input and the edit instruction.
 */
interface BranchInput {
  readonly id: DraftId;
  readonly instruction: string;
  readonly now: DateTime.Utc;
  readonly parent: GenerationRef;
  readonly source: GenerationInput;
}

/**
 * Predicate matching the optional reference stored under the given key.
 */
const hasKey = (key: ReferenceKey) => {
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
    return Result.fail(
      ValidationError.make({
        message: 'Provide the follow-up edit instruction',
      }),
    );
  }

  return Result.succeed(trimmed);
};

/**
 * Fails while a draft still needs its prompt revised after its references changed.
 */
const requireRevisedPrompt = (pending: boolean): Result.Result<void, ValidationError> => {
  if (pending) {
    return Result.fail(
      ValidationError.make({
        message: 'Save the complete revised composition prompt before generating this fresh version',
      }),
    );
  }

  return Result.void;
};

/**
 * Applies requested layout boxes to the draft, validated against its numbered images.
 */
const requireRevisedBoxes = (draft: CompositionFields, boxes: readonly LayoutRow[] | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(boxes)) {
      return draft;
    }

    return {
      ...draft,
      boxes: yield* requireLayoutRows(boxes, images),
    };
  });
};

/**
 * Applies a requested prompt to the draft, validated against its numbered images.
 * Saving a prompt also completes a pending revision.
 */
const requirePromptRevision = (draft: CompositionFields, prompt: string | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(prompt)) {
      return draft;
    }

    const validated = yield* requirePrompt(prompt, images);

    return {
      ...draft,
      prompt: validated,
      revisionPending: false,
    };
  });
};

/**
 * Changing the mode or quantity alone leaves the image description intact.
 */
const sameCreativeChoices = Schema.toEquivalence(StageAnswersSchema.mapFields(Struct.omit(['generationMode', 'groupCount'])));

/**
 * Confirms requested questionnaire answers on the draft, in catalog order and against its numbered images.
 */
const requireRevisedAnswers = (draft: CompositionFields, answers: StageAnswers | undefined, images: ReferenceImages) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(answers)) {
      return draft;
    }

    const confirmed = yield* requireStageAnswers(draft, answers, images);

    return {
      ...draft,
      answers: confirmed,
      revisionPending: draft.revisionPending || (String.isNonEmpty(draft.prompt) && !sameCreativeChoices(draft.answers, confirmed)),
    };
  });
};

/**
 * Applies requested outfits to the draft, clipping outfit text to its storage limits.
 */
const requireRevisedOutfits = (draft: CompositionFields, outfits: readonly Outfit[] | undefined) => {
  return Result.gen(function* () {
    if (Predicate.isUndefined(outfits)) {
      return draft;
    }

    return {
      ...draft,
      outfits: yield* requireOutfits(outfits),
    };
  });
};

/**
 * A user's composition draft: the scene, person and optional reference images plus the prompt and layout
 * that turn them into a generation request. Every change returns a new draft.
 */
export class Composition extends Schema.Class<
  Composition,
  {
    readonly brand: unique symbol;
  }
>('Composition')(COMPOSITION_FIELDS) {
  /**
   * The questionnaire stage the draft asks next, derived from the stage catalog, its images and its answers.
   */
  get nextStage() {
    return nextStage(this);
  }

  /**
   * The draft's attached images in generation order.
   */
  get referenceImages() {
    return referenceImagesOf(this);
  }

  /**
   * Starts an empty draft with no images and no confirmed answers.
   */
  static create(id: DraftId, now: DateTime.Utc) {
    return Composition.make({
      answers: {},
      boxes: [],
      held: false,
      id,
      outfits: [],
      prompt: '',
      references: [],
      resolution: DEFAULT_RESOLUTION,
      revisionPending: false,
      updated: now,
    });
  }

  /**
   * The draft a generation's saved input describes, ready to generate exactly that input again, as a repeat does.
   */
  static fromInput(id: DraftId, input: GenerationInput, now: DateTime.Utc) {
    return Composition.make({
      ...input,
      held: false,
      id,
      revisionPending: false,
      updated: now,
    });
  }

  /**
   * Creates a new draft that revises a completed generation, copying its saved input and requiring a fresh
   * prompt before it can generate.
   */
  static requireBranch({ id, instruction, now, parent, source }: BranchInput) {
    return Result.gen(function* () {
      return Composition.make({
        ...source,
        held: false,
        id,
        parent: Option.some(parent),
        revisionInstruction: yield* requireEditInstruction(instruction),
        revisionPending: true,
        updated: now,
      });
    });
  }

  /**
   * Places a scene or person image. A new primary image invalidates the layout, outfits and prompt written
   * for the previous one, so they are cleared.
   */
  attach(role: Exclude<ImageRole, 'reference'>, image: ImageReference) {
    return replaceFields(Composition, this, {
      boxes: [],
      outfits: [],
      prompt: '',
      [role]: image,
    });
  }

  /**
   * Records the request id of the generation or generation group submitted from this draft, and when it claimed the
   * draft: an individual generation's and a group's claim both carry their time, which bounds a claim that never got
   * its record.
   */
  markSubmitted(requestId: RequestId, now: DateTime.Utc) {
    return replaceFields(Composition, this, {
      claimedAt: Option.some(now),
      lastJob: requestId,
      updated: now,
    });
  }

  /**
   * Attaches or replaces an optional reference image under its key, which a request for a primary image leaves out.
   * The prompt must be revised to cite it, so the draft is marked as having a pending revision.
   */
  requireAttachedReference(key: ReferenceKey | undefined, purpose: string, image: ImageReference) {
    return Result.gen(this, function* () {
      const entry = Struct.assign(image, yield* this.referenceImages.requireNewReference(key, purpose));

      return replaceFields(Composition, this, {
        references: upsertReference(this.references, entry),
        revisionPending: true,
      });
    });
  }

  /**
   * Validates the draft as ready to generate and returns its replacement layout, which renders the provider prompt,
   * together with the snapshot of inputs stored on the generation.
   */
  requireGenerationInput() {
    return Result.gen(this, function* () {
      yield* requireRevisedPrompt(this.revisionPending);
      const { person, scene } = yield* this.referenceImages.requirePair();
      const layout = yield* requireReplacementLayout(this);

      const snapshot: GenerationInput = {
        ...Struct.pick(this, Struct.keys(GenerationInputSchema.fields)),
        person,
        scene,
      };

      return {
        layout,
        snapshot,
      };
    });
  }

  /**
   * Removes an optional reference. Image numbers shift, so the layout is cleared and the prompt must be
   * revised.
   */
  requireRemovedReference(key: ReferenceKey) {
    return Result.gen(this, function* () {
      yield* this.referenceImages.requireAttached(key);

      const references = Array.filter(this.references, Predicate.not(hasKey(key)));

      return replaceFields(Composition, this, {
        boxes: [],
        references,
        revisionPending: true,
      });
    });
  }

  /**
   * Applies validated answer, prompt, layout and setting changes; nothing changes when any of them is invalid.
   */
  requireRevision(changes: CompositionChanges) {
    return Result.gen(this, function* () {
      const withBoxes = yield* requireRevisedBoxes(this, changes.boxes, this.referenceImages);
      const withAnswers = yield* requireRevisedAnswers(withBoxes, changes.answers, this.referenceImages);
      const withPrompt = yield* requirePromptRevision(withAnswers, changes.prompt, this.referenceImages);

      const revised = yield* requireRevisedOutfits(withPrompt, changes.outfits);

      return replaceFields(Composition, this, {
        ...revised,
        held: changes.held ?? this.held,
        resolution: changes.resolution ?? this.resolution,
      });
    });
  }

  /**
   * Checks, before any image is downloaded, that the role is valid and, for an optional reference, that it names its
   * key, its purpose is valid and the draft has room for it.
   */
  requireValidAttachment(role: string, key: ReferenceKey | undefined, purpose: string) {
    return Result.gen(this, function* () {
      yield* requireImageRole(role);

      if (role === 'reference') {
        yield* this.referenceImages.requireNewReference(key, purpose);
      }
    });
  }

  /**
   * Compact listing entry for the drafts overview, with the stage it asks next and what the draft waits for.
   */
  summary() {
    return {
      ...Struct.pick(this, ['id', 'updated']),
      awaiting: awaitingOf(this),
      hasPerson: Predicate.isNotUndefined(this.person),
      hasScene: Predicate.isNotUndefined(this.scene),
      nextStage: this.nextStage,
    };
  }

  /**
   * The draft with an updated last-modified timestamp.
   */
  touch(now: DateTime.Utc) {
    return replaceFields(Composition, this, {
      updated: now,
    });
  }
}
