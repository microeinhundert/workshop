import { Composition } from '../domain/composition.js';
import { imageDimensions, ImageUpload } from '../domain/image.js';
import { requireImageRole } from '../domain/guards.js';
import {
  requireComposition,
  requireGeneration,
  requireStoredResult,
  requireVisibleGeneration,
} from './guards.js';

/** Draft state, reference attachment, and branching from a saved result. */
export class DraftService {
  /** @param {import('./ports.js').Ports} ports */
  constructor(ports) {
    this.ports = ports;
  }

  async loadReferences(references) {
    const images = {};
    for (const [role, reference] of references.entries()) {
      const asset = await this.ports.images.get(reference.id);
      if (asset) images[role] = { ...reference, asset };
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
    return composition.toJSON();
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
      images: await this.loadReferences(composition.references),
    };
  }

  async attachImage(id, { role, file }) {
    // Authorize the existing user-scoped draft before making any external request.
    const composition = await this.composition(id);
    requireImageRole(role);
    const image = new ImageUpload({
      role,
      ...(await this.ports.chatImages.download(file)),
    });
    const imageId = this.ports.ids();
    await this.ports.images.put(imageId, image);
    composition.attach(role, image.reference(imageId));
    return this.save(composition);
  }

  async update(id, changes) {
    const composition = await this.composition(id);
    composition.revise(changes);
    return this.save(composition);
  }

  async edit(ref, instruction) {
    const composition = await this.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    requireGeneration(generation, 'Select a completed generation from this draft');
    requireVisibleGeneration(generation);
    generation.requireReady('Select a completed generation from this draft');
    const result = await this.ports.results.get(ref);
    requireStoredResult(
      result,
      'The generated image is not available; resume its download first',
    );
    const image = { mime: result.mime, data: await result.readBytes() };
    const imageId = this.ports.ids();
    await this.ports.images.put(imageId, image);
    let dimensions = {};
    try {
      const [width, height] = imageDimensions(image.data, image.mime);
      dimensions = { width, height };
    } catch {
      /* BFL may return WebP, whose dimensions need no revalidation here. */
    }
    const child = composition.branch({
      id: this.ports.ids(),
      scene: { id: imageId, mime: image.mime, ...dimensions },
      generation,
      instruction,
      now: this.ports.now(),
    });
    return this.save(child);
  }
}
