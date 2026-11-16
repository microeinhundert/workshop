import { requireStoredResult, requireDownloadOffset } from './guards.js';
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
    };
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
