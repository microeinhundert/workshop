import { Array, Predicate, Result, String, Struct } from 'effect';

import { requireChoices, requireEditInstruction, requireOriginalRevisionReferences, requireOutfits, requireReferencePair, requireRevisedPrompt } from '@/features/drafts/model/guards';
import { ReplacementLayout, requireLayoutRows, requirePrompt } from '@/features/drafts/model/layout';
import { requireReferenceCapacity, requireReferenceExists, requireReferenceKey, requireReferencePurpose } from '@/features/drafts/model/reference-guards';
import { ReferenceImages } from '@/features/drafts/model/reference-images';
import { DEFAULT_RESOLUTION, requireResolution } from '@/features/drafts/model/resolution';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import { textOr } from '@/shared/lib/text';
import type { GenerationRef } from '@/shared/model/identity';
import type { Choices, CompositionRecord, GenerationInput, ImageReference, ImageRole, LayoutRow, OptionalReference, Outfit, ReferenceSet } from '@/shared/model/types';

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

interface BranchInput {
  id: string;
  instruction: string;
  now: string;
  parent: GenerationRef;
  references: ReferenceSet;
  source: GenerationInput;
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
const upsertReference = (references: readonly OptionalReference[], entry: OptionalReference): OptionalReference[] => {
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
 * Layout boxes a branched draft inherits: boxes drawn against a generated base do not
 * match the original references, so only original-mode sources pass theirs on.
 */
const inheritedBoxes = (source: GenerationInput) => {
  if (Predicate.isNotNullish(source.parent) && source.reference_mode !== 'original') {
    return [];
  }

  return source.boxes ?? [];
};

/**
 * Applies a requested output resolution to the draft after validating it.
 */
const reviseResolution = (draft: CompositionRecord, changes: Partial<CompositionRecord>) => {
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
const reviseBoxes = (draft: CompositionRecord, boxes: LayoutRow[] | undefined, imageCount: number) => {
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
const revisePrompt = (draft: CompositionRecord, prompt: string | undefined, imageCount: number) => {
  return Result.gen(function* () {
    if (prompt === undefined) {
      return draft;
    }

    const validated = yield* requirePrompt(prompt, imageCount);

    return { ...Struct.omit(draft, ['revision_pending']), prompt: validated };
  });
};

/**
 * Applies requested layout boxes and prompt to the draft, validated against the
 * number of attached images.
 */
const reviseLayout = (draft: CompositionRecord, changes: Partial<CompositionRecord>) => {
  return Result.gen(function* () {
    const imageCount = PRIMARY_IMAGE_COUNT + Array.length(draft.references ?? []);
    const withBoxes = yield* reviseBoxes(draft, changes.boxes, imageCount);

    return yield* revisePrompt(withBoxes, changes.prompt, imageCount);
  });
};

/**
 * Applies requested styling choices to the draft.
 */
const reviseChoices = (draft: CompositionRecord, choices: Choices | undefined) => {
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
const reviseOutfits = (draft: CompositionRecord, outfits: Outfit[] | undefined) => {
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
const reviseStyling = (draft: CompositionRecord, changes: Partial<CompositionRecord>) => {
  return Result.gen(function* () {
    const withChoices = yield* reviseChoices(draft, changes.choices);

    return yield* reviseOutfits(withChoices, changes.outfits);
  });
};

/**
 * A user's composition draft: the scene, person and optional reference images plus the
 * prompt and layout that turn them into a generation request. Every change replaces the
 * record with a fresh immutable snapshot.
 */
export class Composition {
  /**
   * Stable id of the draft.
   */
  get id() {
    return this.#record.id;
  }

  /**
   * The generation this draft was branched from, or null for an original draft.
   */
  get parent() {
    return structuredClone(this.#record.parent ?? null);
  }

  /**
   * The draft's attached images in generation order.
   */
  get references() {
    return new ReferenceImages(this.#record);
  }

  #record: CompositionRecord;

  /**
   * Wraps a stored record, defaulting the resolution for drafts saved before it existed.
   */
  constructor(record: CompositionRecord) {
    this.#record = immutableSnapshot({
      ...record,
      resolution: record.resolution ?? DEFAULT_RESOLUTION,
    });
  }

  /**
   * Starts an empty draft with the default replace-mode choices.
   */
  static create(id: string, now: string) {
    return new Composition({
      choices: { clothing: 'reference', mode: 'replace', pose: 'scene' },
      id,
      prompt: '',
      updated: now,
    });
  }

  /**
   * Places a scene or person image. A new primary image invalidates the layout, outfits
   * and prompt written for the previous one, so they are cleared.
   */
  attach(role: Exclude<ImageRole, 'reference'>, image: ImageReference) {
    this.#record = immutableSnapshot({
      ...this.#record,
      boxes: [],
      outfits: [],
      prompt: '',
      [role]: image,
    });

    return Result.void;
  }

  /**
   * Attaches or replaces an optional reference image. The prompt must be revised to cite
   * it, so the draft is marked as having a pending revision.
   */
  attachReference(key: string, purpose: string, image: ImageReference) {
    return Result.gen(this, function* () {
      yield* this.validateReferenceAttachment(key, purpose);
      const entry = { ...image, key, purpose: yield* requireReferencePurpose(purpose) };
      this.#record = immutableSnapshot({
        ...this.#record,
        references: upsertReference(this.#record.references ?? [], entry),
        revision_pending: true,
      });
    });
  }

  /**
   * Creates a new draft that revises a completed generation, copying its prompt and
   * settings and requiring a fresh prompt before it can generate.
   */
  branch({ id, instruction, now, parent, references, source }: BranchInput) {
    return Result.gen(function* () {
      yield* requireEditInstruction(instruction);
      yield* requireReferencePair(references);

      return new Composition({
        id,
        ...structuredClone(references),
        boxes: structuredClone(inheritedBoxes(source)),
        choices: structuredClone(source.choices ?? {}),
        outfits: structuredClone(source.outfits ?? []),
        parent: parent.toJSON(),
        prompt: source.prompt ?? '',
        reference_mode: 'original',
        resolution: yield* requireResolution(source.resolution),
        revision_instruction: String.trim(instruction),
        revision_pending: true,
        updated: now,
      });
    });
  }

  /**
   * Validates the draft as ready to generate and returns the provider prompt together with
   * the snapshot of inputs stored on the generation.
   */
  generationInput() {
    return Result.gen(this, function* () {
      const record = this.#record;
      yield* requireOriginalRevisionReferences(record.parent, record.reference_mode);
      yield* requireRevisedPrompt(record.revision_pending);
      yield* this.references.requirePair();
      const layout = yield* ReplacementLayout.make(record);
      const resolution = yield* requireResolution(record.resolution);

      const snapshot: GenerationInput = structuredClone({
        boxes: record.boxes,
        choices: record.choices,
        outfits: record.outfits ?? [],
        parent: record.parent ?? null,
        person: record.person,
        prompt: record.prompt,
        reference_mode: textOr(record.reference_mode, null),
        references: record.references ?? [],
        resolution,
        scene: record.scene,
      });

      return { prompt: layout.toPrompt(), snapshot };
    });
  }

  /**
   * Records the request id of the generation submitted from this draft.
   */
  markSubmitted(requestId: string) {
    this.#record = immutableSnapshot({ ...this.#record, lastJob: requestId });
  }

  /**
   * Removes an optional reference. Image numbers shift, so the layout is cleared and the
   * prompt must be revised.
   */
  removeReference(key: string) {
    return Result.gen(this, function* () {
      const references = this.#record.references ?? [];
      yield* requireReferenceKey(key);
      yield* requireReferenceExists(references, key);
      this.#record = immutableSnapshot({
        ...this.#record,
        boxes: [],
        references: Array.filter(references, (reference) => {
          return reference.key !== key;
        }),
        revision_pending: true,
      });
    });
  }

  /**
   * Applies validated prompt, layout and setting changes; nothing changes when any of
   * them is invalid.
   */
  revise(changes: Partial<CompositionRecord>) {
    return Result.gen(this, function* () {
      const withResolution = yield* reviseResolution(this.#record, changes);
      const withLayout = yield* reviseLayout(withResolution, changes);
      this.#record = immutableSnapshot(yield* reviseStyling(withLayout, changes));
    });
  }

  /**
   * Compact listing entry for the drafts overview.
   */
  summary() {
    return {
      hasPerson: Predicate.isNotNullish(this.#record.person),
      hasScene: Predicate.isNotNullish(this.#record.scene),
      id: this.id,
      updated: this.#record.updated,
    };
  }

  /**
   * Deep copy of the stored record.
   */
  toJSON() {
    return structuredClone(this.#record);
  }

  /**
   * Updates the last-modified timestamp.
   */
  touch(now: string) {
    this.#record = immutableSnapshot({ ...this.#record, updated: now });
  }

  /**
   * Checks that an optional reference key and purpose are valid and that the draft has
   * room for another reference, before any image is downloaded.
   */
  validateReferenceAttachment(key: string, purpose: string) {
    return Result.gen(this, function* () {
      yield* requireReferenceKey(key);
      yield* requireReferencePurpose(purpose);
      yield* requireReferenceCapacity(this.#record.references ?? [], key);
    });
  }
}
