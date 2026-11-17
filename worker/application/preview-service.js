import { requireStoredResult } from './guards.js';
import { previewSpec } from './preview-policy.js';
import { PREVIEW_VERSION } from '../shared/preview-images.js';
import { resultDescriptor } from './result-descriptor.js';

/** Derived images and metadata; original downloads never enter the codec path. */
export class PreviewService {
  constructor({ results, previewRenderer }, access) {
    this.results = results;
    this.renderer = previewRenderer;
    this.access = access;
  }

  async preview(ref) {
    const generation = await this.access.generation(ref);
    generation.requireReady();
    const asset = await this.results.head(ref);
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
          await this.results.get(ref, {
            offset,
            length: Math.min(length, asset.size - offset),
          }),
        );
        return part.readBytes();
      },
    };
  }

  async imageInfo(ref, asset) {
    const saved = await this.results.previewInfo(ref, PREVIEW_VERSION);
    if (saved) return saved;
    const dimensions = await this.renderer.inspect(this.imageSource(ref, asset));
    // Do not re-create preview metadata after deletion raced the codec work.
    await this.access.generation(ref);
    await this.results.savePreviewInfo(ref, PREVIEW_VERSION, dimensions);
    await this.checkPreviewWrite(ref);
    return dimensions;
  }

  async checkPreviewWrite(ref) {
    try {
      await this.access.generation(ref);
    } catch (error) {
      await this.results.removePreviews(ref);
      throw error;
    }
  }

  async image(ref, width, view) {
    const spec = previewSpec(width, view);
    const generation = await this.access.generation(ref);
    generation.requireReady();
    const saved = await this.results.getPreview(ref, spec.key);
    if (saved) return saved;
    const asset = requireStoredResult(await this.results.head(ref));
    const rendered = await this.renderer.render(this.imageSource(ref, asset), spec);
    await this.access.generation(ref);
    await this.results.putPreview(ref, spec.key, rendered);
    await this.checkPreviewWrite(ref);
    return requireStoredResult(await this.results.getPreview(ref, spec.key));
  }
}
