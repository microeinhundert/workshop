import { requireImageRole } from '../domain/guards.js';
import {
  requireComposition,
  requireGeneration,
  requireStoredResult,
  requireBflConnection,
  requireDownloadOffset,
  requireBflKey,
  requireVisibleGeneration,
  requireGalleryCursor,
  requirePollWait,
} from './guards.js';
import { Composition } from '../domain/composition.js';
import { Generation, isGenerationPending } from '../domain/generation.js';
import { imageDimensions, ImageUpload } from '../domain/image.js';

/** Application use cases. Only outbound port contracts cross this boundary. */
export class CompositionService {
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
  async generation(ref) {
    await this.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    requireGeneration(generation);
    requireVisibleGeneration(generation);
    return generation;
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
  async history(id, cursor) {
    const composition = await this.composition(id);
    const page = await this.ports.generations.list(id, cursor);
    return {
      draft_id: id,
      parent: composition.parent,
      generations: page.items.map((generation) => generation.summary()),
      next_cursor: page.cursor,
    };
  }
  async listGenerations(cursor) {
    requireGalleryCursor(cursor);
    const page = await this.ports.generations.listAll(cursor);
    return {
      generations: page.items.map((generation) => {
        const record = generation.toJSON();
        return {
          draft_id: generation.ref.draftId,
          request_id: generation.ref.requestId,
          status: record.status,
          created: record.created || null,
          prompt: record.input?.prompt || '',
        };
      }),
      next_cursor: page.cursor,
    };
  }
  async deleteGeneration(ref) {
    await this.composition(ref.draftId);
    const generation = requireGeneration(await this.ports.generations.get(ref));
    generation.delete(this.ports.now());
    await this.ports.generations.save(generation);
    await this.ports.results.remove(ref);
    return { ...ref.toJSON(), status: 'Deleted', deleted: true };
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
  async generate(ref) {
    const composition = await this.composition(ref.draftId);
    const existing = await this.ports.generations.get(ref);
    if (existing) return existing.toJSON();
    const input = composition.generationInput();
    const key = await this.ports.credentials.get();
    requireBflConnection(key, 'Connect BFL on the private setup page first');
    const generation = Generation.start(ref, input.snapshot, this.ports.now());
    if (!(await this.ports.generations.claim(generation)))
      return ((await this.ports.generations.get(ref)) || generation).toJSON();
    try {
      const images = await this.loadReferences(generation.references);
      generation.submitted(
        await this.ports.generator.submit({ prompt: input.prompt, images }, key),
      );
    } catch {
      generation.uncertain();
    }
    if ((await this.ports.generations.save(generation)) === false)
      return (await this.ports.generations.get(ref)).toJSON();
    composition.markSubmitted(ref.requestId);
    await this.save(composition);
    return generation.toJSON();
  }
  descriptor(generation, asset) {
    return {
      id: generation.ref.requestId,
      draft_id: generation.ref.draftId,
      status: 'Ready',
      result: {
        available: true,
        mime: asset.mime,
        size_bytes: asset.size,
        fetch_url: generation.sourceUrl || null,
      },
    };
  }
  async poll(ref, timeout = 15000) {
    const generation = await this.generation(ref);
    if (generation.ready) {
      const asset = await this.ports.results.head(ref);
      if (asset) return this.descriptor(generation, asset);
    }
    if (!generation.pollingUrl) return generation.toJSON();
    const key = await this.ports.credentials.get();
    requireBflConnection(key, 'Reconnect BFL to resume');
    const result = await this.ports.generator.poll(generation.pollingUrl, key, timeout);
    generation.observe(result);
    if (generation.ready) {
      const image = await this.ports.generator.download(result.result?.sample);
      await this.ports.results.put(ref, image);
      generation.downloaded(result.result.sample);
    }
    if ((await this.ports.generations.save(generation)) === false) {
      await this.ports.results.remove(ref);
      requireVisibleGeneration(await this.ports.generations.get(ref));
    }
    return generation.ready
      ? this.descriptor(generation, await this.ports.results.head(ref))
      : generation.toJSON();
  }
  async waitForGeneration(ref, seconds = 0) {
    requirePollWait(seconds);
    const clock = this.ports.pollingClock;
    const deadline = seconds ? clock.now() + seconds * 1000 : 0;
    let state = await this.poll(ref, seconds ? Math.min(15000, seconds * 1000) : 15000);
    const canContinue = () => isGenerationPending(state.status) && !!state.polling_url;
    while (seconds && canContinue() && clock.now() < deadline) {
      await clock.sleep(Math.min(2000, deadline - clock.now()));
      if (clock.now() >= deadline) break;
      state = await this.poll(ref, Math.min(15000, deadline - clock.now()));
    }
    const summary = state.result
      ? state
      : {
          id: state.id,
          draft_id: state.draft_id,
          status: state.status,
          progress: state.progress ?? null,
          error: state.error ?? null,
          message: state.message ?? null,
        };
    return {
      ...summary,
      polling: {
        continue_polling: canContinue(),
        retry_after_seconds: canContinue() ? 2 : null,
      },
    };
  }
  async preview(ref) {
    const generation = await this.generation(ref);
    generation.requireReady();
    const asset = await this.ports.results.head(ref);
    requireStoredResult(asset);
    return this.descriptor(generation, asset);
  }
  async result(ref) {
    const generation = await this.generation(ref);
    generation.requireReady();
    const asset = await this.ports.results.head(ref);
    requireStoredResult(asset);
    if (!generation.sourceUrl && generation.pollingUrl) {
      try {
        const key = await this.ports.credentials.get();
        const source = key
          ? await this.ports.generator.recoverUrl(generation.pollingUrl, key)
          : null;
        if (source) {
          generation.downloaded(source);
          await this.ports.generations.save(generation);
        }
      } catch {
        /* Stored downloads remain available when an old BFL URL expires. */
      }
    }
    return this.descriptor(generation, asset);
  }
  async resultChunk(ref, offset) {
    const generation = await this.generation(ref);
    generation.requireReady();
    requireDownloadOffset(offset);
    const asset = await this.ports.results.head(ref);
    requireStoredResult(asset);
    if (offset >= asset.size)
      return {
        offset,
        next_offset: offset,
        total_bytes: asset.size,
        eof: true,
        bytes: new Uint8Array(),
      };
    const part = await this.ports.results.get(ref, { offset, length: 49152 });
    const bytes = await part.readBytes();
    return {
      mime: part.mime,
      offset,
      next_offset: offset + bytes.length,
      total_bytes: asset.size,
      eof: offset + bytes.length >= asset.size,
      bytes,
    };
  }
  async download(ref) {
    const generation = await this.generation(ref);
    if (!generation.ready) return null;
    return this.ports.results.get(ref);
  }
  async connect(key) {
    const validatedKey = requireBflKey(key);
    await this.ports.generator.verify(validatedKey);
    await this.ports.credentials.save(validatedKey);
    return { connected: true };
  }
  async disconnect() {
    await this.ports.credentials.remove();
    return { connected: false };
  }
}
