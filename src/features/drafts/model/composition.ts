import { Result } from 'effect';

import { requireChoices, requireEditInstruction, requireOriginalRevisionReferences, requireOutfits, requireReferencePair, requireRevisedPrompt } from '@/features/drafts/model/guards';
import { ReplacementLayout, validateRows, validPrompt } from '@/features/drafts/model/layout';
import { requireReferenceCapacity, requireReferenceExists, requireReferenceKey, requireReferencePurpose } from '@/features/drafts/model/reference-guards';
import { ReferenceImages } from '@/features/drafts/model/reference-images';
import { DEFAULT_RESOLUTION, requireResolution } from '@/features/drafts/model/resolution';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import type { GenerationRef } from '@/shared/model/identity';
import type { CompositionRecord, GenerationInput, ImageReference, ImageRole, OptionalReference, Outfit, ReferenceSet } from '@/shared/model/types';

const PRIMARY_IMAGE_COUNT = 2;

const MAX_OUTFIT_TITLE_LENGTH = 100;

const MAX_OUTFIT_DESCRIPTION_LENGTH = 1000;

interface BranchInput {
  id: string;
  instruction: string;
  now: string;
  parent: GenerationRef;
  references: ReferenceSet;
  source: GenerationInput;
}

const upsertReference = (references: readonly OptionalReference[], entry: OptionalReference) => {
  const isReplacement = references.some((reference) => {
    return reference.key === entry.key;
  });
  if (!isReplacement) {
    return [...references, entry];
  }
  return references.map((reference) => {
    if (reference.key === entry.key) {
      return entry;
    }
    return reference;
  });
};

const clipText = (value: unknown, maxLength: number) => {
  return String(value).slice(0, maxLength);
};

const clipOutfit = (outfit: Outfit): Outfit => {
  return {
    description: clipText(outfit.description, MAX_OUTFIT_DESCRIPTION_LENGTH),
    title: clipText(outfit.title, MAX_OUTFIT_TITLE_LENGTH),
  };
};

const nonEmptyOrNull = (value: null | string | undefined) => {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return value;
};

const inheritedBoxes = (source: GenerationInput) => {
  if (source.parent && source.reference_mode !== 'original') {
    return [];
  }
  return source.boxes ?? [];
};

export class Composition {
  get id() {
    return this.#record.id;
  }

  get parent() {
    return structuredClone(this.#record.parent ?? null);
  }

  get references() {
    return new ReferenceImages(this.#record);
  }

  #record: CompositionRecord;

  constructor(record: CompositionRecord) {
    this.#record = immutableSnapshot({
      ...record,
      resolution: record.resolution ?? DEFAULT_RESOLUTION,
    });
  }

  static create(id: string, now: string) {
    return new Composition({
      choices: { clothing: 'reference', mode: 'replace', pose: 'scene' },
      id,
      prompt: '',
      updated: now,
    });
  }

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
        revision_instruction: instruction.trim(),
        revision_pending: true,
        updated: now,
      });
    });
  }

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
        reference_mode: nonEmptyOrNull(record.reference_mode),
        references: record.references ?? [],
        resolution,
        scene: record.scene,
      });
      return { prompt: layout.toPrompt(), snapshot };
    });
  }

  markSubmitted(requestId: string) {
    this.#record = immutableSnapshot({ ...this.#record, lastJob: requestId });
  }

  removeReference(key: string) {
    return Result.gen(this, function* () {
      const references = this.#record.references ?? [];
      yield* requireReferenceKey(key);
      yield* requireReferenceExists(references, key);
      this.#record = immutableSnapshot({
        ...this.#record,
        boxes: [],
        references: references.filter((reference) => {
          return reference.key !== key;
        }),
        revision_pending: true,
      });
    });
  }

  revise(changes: Partial<CompositionRecord>) {
    return Result.gen(this, function* () {
      const next = structuredClone(this.#record);
      const imageCount = PRIMARY_IMAGE_COUNT + (next.references ?? []).length;
      if (changes.resolution !== undefined) {
        next.resolution = yield* requireResolution(changes.resolution);
      }
      if (changes.boxes !== undefined) {
        next.boxes = yield* validateRows(changes.boxes, imageCount);
      }
      if (changes.prompt !== undefined) {
        next.prompt = yield* validPrompt(changes.prompt, imageCount);
        delete next.revision_pending;
      }
      if (changes.choices) {
        next.choices = structuredClone(yield* requireChoices(changes.choices));
      }
      if (changes.outfits) {
        yield* requireOutfits(changes.outfits);
        next.outfits = changes.outfits.map(clipOutfit);
      }
      this.#record = immutableSnapshot(next);
    });
  }

  summary() {
    return {
      hasPerson: Boolean(this.#record.person),
      hasScene: Boolean(this.#record.scene),
      id: this.id,
      updated: this.#record.updated,
    };
  }

  toJSON() {
    return structuredClone(this.#record);
  }

  touch(now: string) {
    this.#record = immutableSnapshot({ ...this.#record, updated: now });
  }

  validateReferenceAttachment(key: string, purpose: string) {
    return Result.gen(this, function* () {
      yield* requireReferenceKey(key);
      yield* requireReferencePurpose(purpose);
      yield* requireReferenceCapacity(this.#record.references ?? [], key);
    });
  }
}
