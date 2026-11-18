import { Context, Effect, Layer } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireStoredResult } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import { PreviewImages } from '@/features/results/model/ports';
import { previewSpec } from '@/features/results/model/preview-policy';
import { domain } from '@/shared/lib/effects';
import { PREVIEW_VERSION } from '@/shared/lib/preview-images';
import type { GenerationRef } from '@/shared/model/identity';
import { type AssetMetadata, type RangeImageSource, Results } from '@/shared/model/ports';

const make = Effect.gen(function* () {
  const access = yield* GenerationAccess,
    renderer = yield* PreviewImages,
    results = yield* Results;
  const imageSource = (ref: GenerationRef, asset: AssetMetadata): RangeImageSource => {
    return {
      size: asset.size,
      read: (offset, length) =>
        Effect.gen(function* () {
          if (offset >= asset.size || length === 0) return new Uint8Array();
          const found = yield* results.get(ref, {
            offset,
            length: Math.min(length, asset.size - offset),
          });
          return yield* (yield* domain(() => requireStoredResult(found))).readBytes();
        }),
    };
  };
  const checkPreviewWrite = (ref: GenerationRef) => {
    return access.generation(ref).pipe(Effect.tapError(() => results.removePreviews(ref)));
  };
  const imageInfo = Effect.fn('Previews.info')(function* (ref: GenerationRef, asset: AssetMetadata) {
    const saved = yield* results.previewInfo(ref, PREVIEW_VERSION);
    if (saved) {
      return saved;
    }
    const dimensions = yield* renderer.inspect(imageSource(ref, asset));
    yield* access.generation(ref);
    yield* results.savePreviewInfo(ref, PREVIEW_VERSION, dimensions);
    yield* checkPreviewWrite(ref);
    return dimensions;
  });
  const preview = Effect.fn('Previews.describe')(function* (ref: GenerationRef) {
    const generation = yield* access.generation(ref);
    yield* domain(() => {
      return generation.requireReady();
    });
    const found = yield* results.head(ref);
    const asset = yield* domain(() => {
      return requireStoredResult(found);
    });
    return {
      ...resultDescriptor(generation, asset),
      image_dimensions: yield* imageInfo(ref, asset),
      prompt_details: generation.promptDetails(),
    };
  });
  const image = Effect.fn('Previews.image')(function* (ref: GenerationRef, width?: number | string, view?: string) {
    const spec = yield* domain(() => {
      return previewSpec(width, view);
    });
    const generation = yield* access.generation(ref);
    yield* domain(() => {
      return generation.requireReady();
    });
    const saved = yield* results.getPreview(ref, spec.key);
    if (saved) {
      return saved;
    }
    const found = yield* results.head(ref);
    const asset = yield* domain(() => {
      return requireStoredResult(found);
    });
    const rendered = yield* renderer.render(imageSource(ref, asset), spec);
    yield* access.generation(ref);
    yield* results.putPreview(ref, spec.key, rendered);
    yield* checkPreviewWrite(ref);
    const cached = yield* results.getPreview(ref, spec.key);
    return yield* domain(() => {
      return requireStoredResult(cached);
    });
  });
  return { image, preview };
});

export class PreviewService extends Context.Service<PreviewService, Effect.Success<typeof make>>()('Studio/PreviewService') {
  static readonly layer = Layer.effect(PreviewService, make);
}
