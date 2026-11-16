import { GenerationRef } from '../domain/identity.js';
import { Composition } from '../domain/composition.js';
import { ImageUpload } from '../domain/image.js';
import {
  requireReferenceBudget,
  requireStoredReference,
} from '../domain/reference-guards.js';
import { requireImageRole } from '../domain/guards.js';
import {
  requireUnvisitedRevision,
  requireComposition,
  requireGeneration,
  requireVisibleGeneration,
} from './guards.js';

/** Draft state, reference attachment, and prompt-based version branching. */
export class DraftService {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports) {
    this.ports = ports;
  }

  async loadReferences(references) {
    const images = {};
    let total = 0;
    for (const [role, reference] of references.entries()) {
      const asset = await this.ports.images.get(reference.id);
      requireStoredReference(asset);
      total += asset.size;
      requireReferenceBudget(total);
      images[role] = { ...reference, asset };
    }
    return images;
  }

  async composition(id) {
    const composition = await this.ports.compositions.get(id);
    requireComposition(composition);
    return composition;
  }

  async save(composition) {
    composition.touch(this.ports.now());
    await this.ports.compositions.save(composition);
    return { ...composition.toJSON(), reference_map: composition.references.mapping() };
  }

  async status(draftId) {
    return {
      connected: await this.ports.credentials.configured(),
      drafts: (await this.ports.compositions.list()).map((composition) =>
        composition.summary(),
      ),
      draft_id: draftId || null,
    };
  }

  async create() {
    return this.save(Composition.create(this.ports.ids(), this.ports.now()));
  }

  async read(id) {
    const composition = await this.composition(id);
    return {
      ...composition.toJSON(),
      reference_map: composition.references.mapping(),
      images: await this.loadReferences(composition.references),
    };
  }

  async attachImage(id, { role, file, reference_key, purpose }) {
    // Authorize the existing user-scoped draft before making any external request.
    const composition = await this.composition(id);
    requireImageRole(role);
    if (role === 'reference')
      composition.validateReferenceAttachment(reference_key, purpose);
    const image = new ImageUpload({
      role,
      ...(await this.ports.chatImages.download(file)),
    });
    let total = image.data.length;
    for (const [slot, reference] of composition.references.entries()) {
      if (slot === role || (role === 'reference' && reference.key === reference_key))
        continue;
      const asset = requireStoredReference(await this.ports.images.get(reference.id));
      total += asset.size;
    }
    requireReferenceBudget(total);
    const imageId = this.ports.ids();
    await this.ports.images.put(imageId, image);
    if (role === 'reference')
      composition.attachReference(reference_key, purpose, image.reference(imageId));
    else composition.attach(role, image.reference(imageId));
    return this.save(composition);
  }

  async removeReference(id, key) {
    const composition = await this.composition(id);
    composition.removeReference(key);
    return this.save(composition);
  }

  async update(id, changes) {
    const composition = await this.composition(id);
    composition.revise(changes);
    return this.save(composition);
  }

  async originalReferences(generation) {
    const { person, references = [] } = generation.inputSnapshot;
    const visited = new Set();
    while (true) {
      const input = generation.inputSnapshot;
      if (!input.parent || input.reference_mode === 'original')
        return { scene: input.scene, person, references };
      const ref = new GenerationRef(input.parent.draft_id, input.parent.request_id);
      requireUnvisitedRevision(ref, visited);
      await this.composition(ref.draftId);
      generation = requireGeneration(
        await this.ports.generations.get(ref),
        'Original reference history is unavailable; start from the original uploaded photos',
      );
      requireVisibleGeneration(generation);
    }
  }

  async edit(ref, instruction) {
    const composition = await this.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    requireGeneration(generation, 'Select a completed generation from this draft');
    requireVisibleGeneration(generation);
    generation.requireReady('Select a completed generation from this draft');
    const source = generation.inputSnapshot;
    const references = await this.originalReferences(generation);
    const child = composition.branch({
      id: this.ports.ids(),
      source,
      references,
      generation,
      instruction,
      now: this.ports.now(),
    });
    return this.save(child);
  }
}
