import { Generation } from '../domain/generation.js';
import { GenerationPolling } from './generation-polling.js';
import { POLL_REQUEST_TIMEOUT_MS } from './polling-policy.js';
import { resultDescriptor } from './result-descriptor.js';
import {
  requireGeneration,
  requireVisibleGeneration,
  requireBflConnection,
  requireGalleryCursor,
} from './guards.js';

/** Generation submission, lifecycle, history and deletion, scoped through drafts. */
export class GenerationService {
  /**
   * @param {import('./ports.js').Ports} ports
   * @param {import('./draft-service.js').DraftService} drafts
   */
  constructor(ports, drafts) {
    this.ports = ports;
    this.drafts = drafts;
    this.polling = new GenerationPolling({
      clock: ports.pollingClock,
      check: (ref, timeout) => this.poll(ref, timeout),
    });
  }

  async generation(ref) {
    await this.drafts.composition(ref.draftId);
    const generation = await this.ports.generations.get(ref);
    requireGeneration(generation);
    requireVisibleGeneration(generation);
    return generation;
  }

  async history(id, cursor) {
    const composition = await this.drafts.composition(id);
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
      generations: page.items.map((generation) => generation.gallerySummary()),
      next_cursor: page.cursor,
    };
  }

  async deleteGeneration(ref) {
    await this.drafts.composition(ref.draftId);
    const generation = requireGeneration(await this.ports.generations.get(ref));
    generation.delete(this.ports.now());
    await this.ports.generations.save(generation);
    await this.ports.results.remove(ref);
    return { ...ref.toJSON(), status: 'Deleted', deleted: true };
  }

  async generate(ref) {
    const composition = await this.drafts.composition(ref.draftId);
    const existing = await this.ports.generations.get(ref);
    if (existing) return existing.toJSON();
    const input = composition.generationInput();
    const images = await this.drafts.loadReferences(composition.references);
    const key = await this.ports.credentials.get();
    requireBflConnection(key, 'Connect BFL on the private setup page first');
    const generation = Generation.start(
      ref,
      input.snapshot,
      this.ports.now(),
      input.prompt,
    );
    if (!(await this.ports.generations.claim(generation)))
      return ((await this.ports.generations.get(ref)) || generation).toJSON();
    try {
      generation.submitted(
        await this.ports.generator.submit(
          { prompt: input.prompt, images, resolution: input.snapshot.resolution },
          key,
        ),
      );
    } catch {
      generation.uncertain();
    }
    if ((await this.ports.generations.save(generation)) === false)
      return (await this.ports.generations.get(ref)).toJSON();
    composition.markSubmitted(ref.requestId);
    await this.drafts.save(composition);
    return generation.toJSON();
  }

  async poll(ref, timeout = POLL_REQUEST_TIMEOUT_MS) {
    const generation = await this.generation(ref);
    if (generation.ready) {
      const asset = await this.ports.results.head(ref);
      if (asset) return resultDescriptor(generation, asset);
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
      ? resultDescriptor(generation, await this.ports.results.head(ref))
      : generation.toJSON();
  }

  async waitForGeneration(ref, seconds = 0) {
    return this.polling.wait(ref, seconds);
  }
}
