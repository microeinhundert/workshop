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

const copy = (value) => JSON.parse(JSON.stringify(value));

/** Owns deterministic ordering of primary and optional generation references. */
export class ReferenceImages {
  constructor({ scene, person, references = [] }) {
    this.scene = scene;
    this.person = person;
    this.additional = structuredClone(references);
  }

  requirePair() {
    requireReferencePair(this);
    return this;
  }

  entries() {
    return [
      ...['scene', 'person']
        .filter((role) => this[role])
        .map((role) => [role, structuredClone(this[role])]),
      ...this.additional.map((reference, index) => [
        `ref_image_${index + 2}`,
        structuredClone(reference),
      ]),
    ];
  }
  mapping() {
    return this.entries().map(([role, reference]) => {
      const index =
        role === 'scene' ? 0 : role === 'person' ? 1 : Number(role.slice(10));
      return {
        role,
        id: reference.id,
        key: reference.key || role,
        purpose: reference.purpose || role,
        tag: `ref_image_${index}`,
        image_number: index + 1,
      };
    });
  }
}

export class Composition {
  #record;
  constructor(record) {
    this.#record = copy({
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
    this.#record[role] = image;
    this.#record.prompt = '';
    this.#record.boxes = [];
    this.#record.outfits = [];
  }

  validateReferenceAttachment(key, purpose) {
    requireReferenceKey(key);
    requireReferencePurpose(purpose);
    requireReferenceCapacity(this.#record.references || [], key);
  }

  attachReference(key, purpose, image) {
    this.validateReferenceAttachment(key, purpose);
    const references = this.#record.references || [];
    const entry = { ...copy(image), key, purpose: requireReferencePurpose(purpose) };
    const index = references.findIndex((item) => item.key === key);
    if (index < 0) references.push(entry);
    else references[index] = entry;
    this.#record.references = references;
    this.#record.revision_pending = true;
  }

  removeReference(key) {
    requireReferenceKey(key);
    requireReferenceExists(this.#record.references || [], key);
    this.#record.references = this.#record.references.filter(
      (item) => item.key !== key,
    );
    this.#record.boxes = [];
    this.#record.revision_pending = true;
  }

  revise(changes) {
    if (changes.resolution !== undefined)
      this.#record.resolution = requireResolution(changes.resolution);
    if (changes.boxes !== undefined)
      this.#record.boxes = validateRows(
        changes.boxes,
        2 + (this.#record.references || []).length,
      );
    if (changes.prompt !== undefined) {
      this.#record.prompt = validPrompt(
        changes.prompt,
        2 + (this.#record.references || []).length,
      );
      delete this.#record.revision_pending;
    }
    if (changes.choices) {
      requireChoices(changes.choices);
      this.#record.choices = copy(changes.choices);
    }
    if (changes.outfits) {
      requireOutfits(changes.outfits);
      this.#record.outfits = changes.outfits.map((outfit) => ({
        title: String(outfit.title).slice(0, 100),
        description: String(outfit.description).slice(0, 1000),
      }));
    }
  }

  generationInput() {
    requireOriginalRevisionReferences(this.#record.parent, this.#record.reference_mode);
    requireRevisedPrompt(this.#record.revision_pending);
    this.references.requirePair();
    return {
      prompt: new ReplacementLayout(this.#record).toPrompt(),
      snapshot: copy({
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
      ...copy(references),
      resolution: requireResolution(source.resolution),
      reference_mode: 'original',
      parent: generation.ref.toJSON(),
      choices: copy(source.choices || {}),
      outfits: copy(source.outfits || []),
      prompt: source.prompt || '',
      boxes: copy(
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
    this.#record.lastJob = requestId;
  }
  touch(now) {
    this.#record.updated = now;
  }
  toJSON() {
    return copy(this.#record);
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
