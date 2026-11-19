import { Context, Effect, Layer, Number, Predicate } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireStoredResult } from '@/features/generations/lib/guards';
import { storedResultMetadata } from '@/features/results/lib/stored-result';
import { PreviewImages, type PreviewRenderer } from '@/features/results/model/ports';
import { type PreviewSpec, previewSpec } from '@/features/results/model/preview-policy';
import { domain, perCall } from '@/shared/lib/effects';
import { PREVIEW_VERSION } from '@/shared/lib/preview-images';
import type { GenerationRef } from '@/shared/model/identity';
import { type AssetMetadata, type RangeImageSource, Results, type ResultStore } from '@/shared/model/ports';

/**
 * The services the preview use cases work with.
 */
interface PreviewDependencies {
  readonly generationAccess: (typeof GenerationAccess)['Service'];
  readonly renderer: PreviewRenderer;
  readonly results: ResultStore;
}

/**
 * Exposes a stored original as a ranged byte source, so codecs read only the parts they need.
 */
const rangeImageSource = (results: ResultStore, ref: GenerationRef, asset: AssetMetadata): RangeImageSource => {
  /**
   * Reads up to `length` bytes from `offset`, clamped to the end of the original.
   */
  const read = Effect.fnUntraced(function* (offset: number, length: number) {
    if (offset >= asset.size || length === 0) {
      return new Uint8Array();
    }

    const found = yield* results.get(ref, { length: Number.min(length, asset.size - offset), offset });

    const part = yield* domain(() => {
      return requireStoredResult(found);
    });

    return yield* part.readBytes;
  });

  return { read, size: asset.size };
};

/**
 * Loads a generation the user may access and requires it to be finished.
 */
const readyGeneration = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ref: GenerationRef) {
  const generation = yield* dependencies.generationAccess.generation(ref);
  yield* domain(() => {
    return generation.requireReady();
  });

  return generation;
});

/**
 * Re-checks access after a cache write and drops the cache when the generation vanished meanwhile.
 */
const confirmPreviewWrite = (dependencies: PreviewDependencies, ref: GenerationRef) => {
  return dependencies.generationAccess.generation(ref).pipe(
    Effect.tapError(() => {
      return dependencies.results.removePreviews(ref);
    }),
  );
};

/**
 * The oriented dimensions of an original, inspected once and then cached next to its previews.
 */
const imageInfo = Effect.fn('Previews.info')(function* (dependencies: PreviewDependencies, ref: GenerationRef, asset: AssetMetadata) {
  const { generationAccess, renderer, results } = dependencies;
  const saved = yield* results.previewInfo(ref, PREVIEW_VERSION);

  if (Predicate.isNotNull(saved)) {
    return saved;
  }

  const dimensions = yield* renderer.inspect(rangeImageSource(results, ref, asset));
  yield* generationAccess.generation(ref);
  yield* results.savePreviewInfo(ref, PREVIEW_VERSION, dimensions);
  yield* confirmPreviewWrite(dependencies, ref);

  return dimensions;
});

/**
 * Renders a preview from the stored original and caches it, unless the generation was deleted while rendering.
 */
const renderAndCachePreview = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ref: GenerationRef, spec: PreviewSpec) {
  const { generationAccess, renderer, results } = dependencies;
  const asset = yield* storedResultMetadata(results, ref);
  const rendered = yield* renderer.render(rangeImageSource(results, ref, asset), spec);
  yield* generationAccess.generation(ref);
  yield* results.putPreview(ref, spec.key, rendered);
  yield* confirmPreviewWrite(dependencies, ref);
});

/**
 * Builds the operation that describes a finished generation for its detail page: its stored image's type, size and
 * dimensions, and the prompt it was generated from.
 */
const resultInfoOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.resultInfo')(function* (ref: GenerationRef) {
    const generation = yield* readyGeneration(dependencies, ref);
    const asset = yield* storedResultMetadata(dependencies.results, ref);
    const dimensions = yield* imageInfo(dependencies, ref, asset);

    return {
      draft_id: ref.draftId,
      mime: asset.mime,
      prompt: generation.promptDetails(),
      request_id: ref.requestId,
      size_bytes: asset.size,
      ...dimensions,
    };
  });
};

/**
 * Builds the operation that returns the cached preview for a view and width, rendering and caching it on
 * first request.
 */
const imageOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.image')(function* (ref: GenerationRef, width?: number | string, view?: string) {
    const spec = yield* domain(() => {
      return previewSpec(width, view);
    });

    yield* readyGeneration(dependencies, ref);
    const saved = yield* dependencies.results.getPreview(ref, spec.key);

    if (Predicate.isNotNull(saved)) {
      return saved;
    }

    yield* renderAndCachePreview(dependencies, ref, spec);
    const cached = yield* dependencies.results.getPreview(ref, spec.key);

    return yield* domain(() => {
      return requireStoredResult(cached);
    });
  });
};

/**
 * Builds the preview use cases: the detail page description and the cached preview images.
 */
const make = Effect.gen(function* () {
  const generationAccess = yield* GenerationAccess;
  const renderer = yield* PreviewImages;

  const dependencies = Effect.map(Effect.service(Results), (results): PreviewDependencies => {
    return { generationAccess, renderer, results };
  });

  return { image: perCall(dependencies, imageOperation), resultInfo: perCall(dependencies, resultInfoOperation) };
});

export class PreviewService extends Context.Service<PreviewService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/results/lib/preview-service/PreviewService') {
  static readonly layer = Layer.effect(PreviewService, make);
}
