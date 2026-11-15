import { ReplacementLayout, validPrompt, validateRows } from './layout.js';

const copy = (value) => JSON.parse(JSON.stringify(value));

/** Owns role ordering and the reference pair used by a generation. */
export class ReferenceImages {
  constructor({ scene, person }) {
    this.scene = scene;
    this.person = person;
  }

  requirePair() {
    if (!this.scene || !this.person) throw Error('Add scene and person images first');
    return this;
  }

  entries() {
    return ['scene', 'person']
      .filter((role) => this[role])
      .map((role) => [role, structuredClone(this[role])]);
  }
}

export class Composition {
  #record;
  constructor(record) {
    this.#record = copy(record);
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

  revise(changes) {
    if (changes.boxes !== undefined) this.#record.boxes = validateRows(changes.boxes);
    if (changes.prompt !== undefined) this.#record.prompt = validPrompt(changes.prompt);
    if (changes.choices) {
      if (JSON.stringify(changes.choices).length > 10000)
        throw Error('Choices too long');
      this.#record.choices = copy(changes.choices);
    }
    if (changes.outfits) {
      if (!Array.isArray(changes.outfits) || changes.outfits.length > 6)
        throw Error('Invalid outfits');
      this.#record.outfits = changes.outfits.map((outfit) => ({
        title: String(outfit.title).slice(0, 100),
        description: String(outfit.description).slice(0, 1000),
      }));
    }
  }

  generationInput() {
    this.references.requirePair();
    return {
      prompt: new ReplacementLayout(this.#record).toPrompt(),
      snapshot: copy({
        scene: this.#record.scene,
        person: this.#record.person,
        prompt: this.#record.prompt,
        boxes: this.#record.boxes,
        parent: this.#record.parent || null,
      }),
    };
  }

  branch({ id, scene, generation, instruction, now }) {
    if (
      typeof instruction !== 'string' ||
      !instruction.trim() ||
      instruction.length > 20000
    )
      throw Error('Provide the follow-up edit instruction');
    const person = generation.personReference(this.#record.person);
    return new Composition({
      id,
      scene,
      person: copy(person),
      parent: generation.ref.toJSON(),
      choices: { mode: 'followup', instruction },
      prompt:
        'Edit image 1: ' +
        instruction.trim() +
        '. Render the edited person with the identity supplied by image 2.',
      boxes: [],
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
