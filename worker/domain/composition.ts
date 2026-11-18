import { Result } from 'effect';
import type {
  CompositionRecord,
  ImageReference,
  GenerationInput,
  ImageRole,
  ReferenceSet,
} from './types.ts';
import type { Generation } from './generation.ts';
import {
  requireReferencePair,
  requireChoices,
  requireOutfits,
  requireEditInstruction,
  requireRevisedPrompt,
  requireOriginalRevisionReferences,
} from './guards.ts';
import {
  requireReferenceKey,
  requireReferencePurpose,
  requireReferenceCapacity,
  requireReferenceExists,
} from './reference-guards.ts';
import { DEFAULT_RESOLUTION, requireResolution } from './generation-settings.ts';
import { ReplacementLayout, validPrompt, validateRows } from './layout.ts';

import { ReferenceImages } from './reference-images.ts';
import { immutableSnapshot } from '../shared/snapshot.ts';

export class Composition {
  #record: CompositionRecord;
  constructor(record: CompositionRecord) {
    this.#record = immutableSnapshot({
      ...record,
      resolution: record.resolution ?? DEFAULT_RESOLUTION,
    });
  }

  static create(id: string, now: string) {
    return new Composition({
      id,
      choices: { mode: 'replace', clothing: 'reference', pose: 'scene' },
      prompt: '',
      updated: now,
    });
  }

  get id() {
    return this.#record.id;
  }
  get parent() {
    return structuredClone(this.#record.parent || null);
  }
  get references() {
    return new ReferenceImages(this.#record);
  }

  attach(role: Exclude<ImageRole, 'reference'>, image: ImageReference) {
    this.#record = immutableSnapshot({
      ...this.#record,
      [role]: image,
      prompt: '',
      boxes: [],
      outfits: [],
    });
    return Result.succeed(undefined);
  }

  validateReferenceAttachment(key: string, purpose: string) {
    const self = this;
    return Result.gen(function* () {
      yield* requireReferenceKey(key);
      yield* requireReferencePurpose(purpose);
      yield* requireReferenceCapacity(self.#record.references || [], key);
    });
  }
  attachReference(key: string, purpose: string, image: ImageReference) {
    const self = this;
    return Result.gen(function* () {
      yield* self.validateReferenceAttachment(key, purpose);
      const references = self.#record.references || [];
      const entry = { ...image, key, purpose: yield* requireReferencePurpose(purpose) };
      self.#record = immutableSnapshot({
        ...self.#record,
        references: references.some((item) => item.key === key)
          ? references.map((item) => (item.key === key ? entry : item))
          : [...references, entry],
        revision_pending: true,
      });
    });
  }
  removeReference(key: string) {
    const self = this;
    return Result.gen(function* () {
      yield* requireReferenceKey(key);
      yield* requireReferenceExists(self.#record.references || [], key);
      self.#record = immutableSnapshot({
        ...self.#record,
        references: (self.#record.references || []).filter((item) => item.key !== key),
        boxes: [],
        revision_pending: true,
      });
    });
  }
  revise(changes: Partial<CompositionRecord>) {
    const self = this;
    return Result.gen(function* () {
      const next = structuredClone(self.#record),
        count = 2 + (next.references || []).length;
      if (changes.resolution !== undefined)
        next.resolution = yield* requireResolution(changes.resolution);
      if (changes.boxes !== undefined)
        next.boxes = yield* validateRows(changes.boxes, count);
      if (changes.prompt !== undefined) {
        next.prompt = yield* validPrompt(changes.prompt, count);
        delete next.revision_pending;
      }
      if (changes.choices)
        next.choices = structuredClone(yield* requireChoices(changes.choices));
      if (changes.outfits) {
        yield* requireOutfits(changes.outfits);
        next.outfits = changes.outfits.map((outfit) => ({
          title: String(outfit.title).slice(0, 100),
          description: String(outfit.description).slice(0, 1000),
        }));
      }
      self.#record = immutableSnapshot(next);
    });
  }
  generationInput() {
    const self = this;
    return Result.gen(function* () {
      yield* requireOriginalRevisionReferences(
        self.#record.parent,
        self.#record.reference_mode,
      );
      yield* requireRevisedPrompt(self.#record.revision_pending);
      yield* self.references.requirePair();
      const layout = yield* ReplacementLayout.make(self.#record);
      const snapshot: GenerationInput = structuredClone({
        resolution: yield* requireResolution(self.#record.resolution),
        scene: self.#record.scene,
        person: self.#record.person,
        references: self.#record.references || [],
        prompt: self.#record.prompt,
        boxes: self.#record.boxes,
        parent: self.#record.parent || null,
        choices: self.#record.choices,
        outfits: self.#record.outfits || [],
        reference_mode: self.#record.reference_mode || null,
      });
      return { prompt: layout.toPrompt(), snapshot };
    });
  }
  branch({
    id,
    source,
    references,
    generation,
    instruction,
    now,
  }: {
    id: string;
    source: GenerationInput;
    references: ReferenceSet;
    generation: Generation;
    instruction: string;
    now: string;
  }) {
    return Result.gen(function* () {
      yield* requireEditInstruction(instruction);
      yield* requireReferencePair(references);
      return new Composition({
        id,
        ...structuredClone(references),
        resolution: yield* requireResolution(source.resolution),
        reference_mode: 'original',
        parent: generation.ref.toJSON(),
        choices: structuredClone(source.choices || {}),
        outfits: structuredClone(source.outfits || []),
        prompt: source.prompt || '',
        boxes: structuredClone(
          !source.parent || source.reference_mode === 'original'
            ? source.boxes || []
            : [],
        ),
        revision_instruction: instruction.trim(),
        revision_pending: true,
        updated: now,
      });
    });
  }

  markSubmitted(requestId: string) {
    this.#record = immutableSnapshot({ ...this.#record, lastJob: requestId });
  }
  touch(now: string) {
    this.#record = immutableSnapshot({ ...this.#record, updated: now });
  }
  toJSON() {
    return structuredClone(this.#record);
  }
  summary() {
    return {
      id: this.id,
      updated: this.#record.updated,
      hasScene: !!this.#record.scene,
      hasPerson: !!this.#record.person,
    };
  }
}
