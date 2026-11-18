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
  const generationAccess = yield* GenerationAccess;
  const renderer = yield* PreviewImages;
  const results = yield* Results;

  const imageSource = (ref: GenerationRef, asset: AssetMetadata): RangeImageSource => {
    const read = Effect.fnUntraced(function* (offset: number, length: number) {
      if (offset >= asset.size || length === 0) {
        return new Uint8Array();
      }
      const found = yield* results.get(ref, { length: Math.min(length, asset.size - offset), offset });
      const part = yield* domain(() => {
        return requireStoredResult(found);
      });
      return yield* part.readBytes();
    });
    return { read, size: asset.size };
  };

  const storedAsset = Effect.fnUntraced(function* (ref: GenerationRef) {
    const found = yield* results.head(ref);
    return yield* domain(() => {
      return requireStoredResult(found);
    });
  });

  const readyGeneration = Effect.fnUntraced(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return generation.requireReady();
    });
    return generation;
  });

  /** Re-checks access after a cache write and drops the cache when the generation vanished meanwhile. */
  const confirmPreviewWrite = (ref: GenerationRef) => {
    return generationAccess.generation(ref).pipe(
      Effect.tapError(() => {
        return results.removePreviews(ref);
      }),
    );
  };

  const imageInfo = Effect.fn('Previews.info')(function* (ref: GenerationRef, asset: AssetMetadata) {
    const saved = yield* results.previewInfo(ref, PREVIEW_VERSION);
    if (saved) {
      return saved;
    }
    const dimensions = yield* renderer.inspect(imageSource(ref, asset));
    yield* generationAccess.generation(ref);
    yield* results.savePreviewInfo(ref, PREVIEW_VERSION, dimensions);
    yield* confirmPreviewWrite(ref);
    return dimensions;
  });

  const preview = Effect.fn('Previews.describe')(function* (ref: GenerationRef) {
    const generation = yield* readyGeneration(ref);
    const asset = yield* storedAsset(ref);
    return {
      ...resultDescriptor(generation, asset),
      image_dimensions: yield* imageInfo(ref, asset),
      prompt_details: generation.promptDetails(),
    };
  });

  const image = Effect.fn('Previews.image')(function* (ref: GenerationRef, width?: string | number, view?: string) {
    const spec = yield* domain(() => {
      return previewSpec(width, view);
    });
    yield* readyGeneration(ref);
    const saved = yield* results.getPreview(ref, spec.key);
    if (saved) {
      return saved;
    }
    const asset = yield* storedAsset(ref);
    const rendered = yield* renderer.render(imageSource(ref, asset), spec);
    yield* generationAccess.generation(ref);
    yield* results.putPreview(ref, spec.key, rendered);
    yield* confirmPreviewWrite(ref);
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
