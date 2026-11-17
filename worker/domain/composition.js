import {
  requireReferencePair,
  requireChoices,
  requireOutfits,
  requireEditInstruction,
  requireRevisedPrompt,
  requireOriginalRevisionReferences,
} from './guards.js';
import {
  requireReferenceKey,
  requireReferencePurpose,
  requireReferenceCapacity,
  requireReferenceExists,
} from './reference-guards.js';
import { DEFAULT_RESOLUTION, requireResolution } from './generation-settings.js';
import { ReplacementLayout, validPrompt, validateRows } from './layout.js';

import { ReferenceImages } from './reference-images.js';
import { immutableSnapshot } from '../shared/snapshot.js';

export class Composition {
  #record;
  constructor(record) {
    this.#record = immutableSnapshot({
      ...record,
      resolution: record.resolution ?? DEFAULT_RESOLUTION,
    });
  }

  static create(id, now) {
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

  attach(role, image) {
    this.#record = immutableSnapshot({
      ...this.#record,
      [role]: image,
      prompt: '',
      boxes: [],
      outfits: [],
    });
  }

  validateReferenceAttachment(key, purpose) {
    requireReferenceKey(key);
    requireReferencePurpose(purpose);
    requireReferenceCapacity(this.#record.references || [], key);
  }

  attachReference(key, purpose, image) {
    this.validateReferenceAttachment(key, purpose);
    const references = this.#record.references || [];
    const entry = { ...image, key, purpose: requireReferencePurpose(purpose) };
    const exists = references.some((item) => item.key === key);
    this.#record = immutableSnapshot({
      ...this.#record,
      references: exists
        ? references.map((item) => (item.key === key ? entry : item))
        : [...references, entry],
      revision_pending: true,
    });
  }

  removeReference(key) {
    requireReferenceKey(key);
    requireReferenceExists(this.#record.references || [], key);
    this.#record = immutableSnapshot({
      ...this.#record,
      references: this.#record.references.filter((item) => item.key !== key),
      boxes: [],
      revision_pending: true,
    });
  }

  revise(changes) {
    const next = structuredClone(this.#record);
    if (changes.resolution !== undefined)
      next.resolution = requireResolution(changes.resolution);
    if (changes.boxes !== undefined)
      next.boxes = validateRows(changes.boxes, 2 + (next.references || []).length);
    if (changes.prompt !== undefined) {
      next.prompt = validPrompt(changes.prompt, 2 + (next.references || []).length);
      delete next.revision_pending;
    }
    if (changes.choices) {
      requireChoices(changes.choices);
      next.choices = structuredClone(changes.choices);
    }
    if (changes.outfits) {
      requireOutfits(changes.outfits);
      next.outfits = changes.outfits.map((outfit) => ({
        title: String(outfit.title).slice(0, 100),
        description: String(outfit.description).slice(0, 1000),
      }));
    }
    this.#record = immutableSnapshot(next);
  }

  generationInput() {
    requireOriginalRevisionReferences(this.#record.parent, this.#record.reference_mode);
    requireRevisedPrompt(this.#record.revision_pending);
    this.references.requirePair();
    return {
      prompt: new ReplacementLayout(this.#record).toPrompt(),
      snapshot: structuredClone({
        resolution: requireResolution(this.#record.resolution),
        scene: this.#record.scene,
        person: this.#record.person,
        references: this.#record.references || [],
        prompt: this.#record.prompt,
        boxes: this.#record.boxes,
        parent: this.#record.parent || null,
        choices: this.#record.choices,
        outfits: this.#record.outfits || [],
        reference_mode: this.#record.reference_mode || null,
      }),
    };
  }

  branch({ id, source, references, generation, instruction, now }) {
    requireEditInstruction(instruction);
    requireReferencePair(references);
    return new Composition({
      id,
      ...structuredClone(references),
      resolution: requireResolution(source.resolution),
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
  }

  markSubmitted(requestId) {
    this.#record = immutableSnapshot({ ...this.#record, lastJob: requestId });
  }
  touch(now) {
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
