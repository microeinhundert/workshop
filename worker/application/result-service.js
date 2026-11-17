import { requireStoredResult, requireDownloadOffset } from './guards.js';
import { previewSpec } from './preview-policy.js';
import { PREVIEW_VERSION } from '../shared/preview-images.js';
import { resultDescriptor } from './result-descriptor.js';

/** Read and recover stored results without entering the submission path. */
export class ResultService {
  /**
   * @param {import('./ports.js').Ports} ports
   * @param {(ref: import('../domain/identity.js').GenerationRef) => Promise<import('../domain/generation.js').Generation>} loadGeneration
   */
  constructor(ports, loadGeneration) {
    this.ports = ports;
    this.loadGeneration = loadGeneration;
  }

  async preview(ref) {
    const generation = await this.loadGeneration(ref);
    generation.requireReady();
    const asset = await this.ports.results.head(ref);
    requireStoredResult(asset);
    return {
      ...resultDescriptor(generation, asset),
      prompt_details: generation.promptDetails(),
      image_dimensions: await this.imageInfo(ref, asset),
    };
  }

  imageSource(ref, asset) {
    return {
      size: asset.size,
      read: async (offset, length) => {
        if (offset >= asset.size || length === 0) return new Uint8Array();
        const part = requireStoredResult(
          await this.ports.results.get(ref, {
            offset,
            length: Math.min(length, asset.size - offset),
          }),
        );
        return part.readBytes();
      },
    };
  }

  async imageInfo(ref, asset) {
    const saved = await this.ports.results.previewInfo(ref, PREVIEW_VERSION);
    if (saved) return saved;
    const dimensions = await this.ports.previewRenderer.inspect(
      this.imageSource(ref, asset),
    );
    // Do not re-create preview metadata after deletion raced the codec work.
    await this.loadGeneration(ref);
    await this.ports.results.savePreviewInfo(ref, PREVIEW_VERSION, dimensions);
    await this.checkPreviewWrite(ref);
    return dimensions;
  }

  async checkPreviewWrite(ref) {
    try {
      await this.loadGeneration(ref);
    } catch (error) {
      await this.ports.results.removePreviews(ref);
      throw error;
    }
  }

  async image(ref, width, view) {
    const spec = previewSpec(width, view);
    const generation = await this.loadGeneration(ref);
    generation.requireReady();
    const saved = await this.ports.results.getPreview(ref, spec.key);
    if (saved) return saved;
    const asset = requireStoredResult(await this.ports.results.head(ref));
    const rendered = await this.ports.previewRenderer.render(
      this.imageSource(ref, asset),
      spec,
    );
    await this.loadGeneration(ref);
    await this.ports.results.putPreview(ref, spec.key, rendered);
    await this.checkPreviewWrite(ref);
    return requireStoredResult(await this.ports.results.getPreview(ref, spec.key));
  }

  async result(ref) {
    const generation = await this.loadGeneration(ref);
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
    return resultDescriptor(generation, asset);
  }

  async resultChunk(ref, offset) {
    const generation = await this.loadGeneration(ref);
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
    const generation = await this.loadGeneration(ref);
    if (!generation.ready) return null;
    return this.ports.results.get(ref);
  }
}
