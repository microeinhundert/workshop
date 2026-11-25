import { Context, Effect, Layer, Option, Struct } from 'effect';

import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { type ReadyResult, StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { DerivedFileSchema } from '#src/features/generations/model/derived-file.ts';
import { generationLineage } from '#src/features/generations/model/generation-lineage.ts';
import { requireStoredResult } from '#src/features/generations/model/stored-result-guard.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import { type PreviewRequest, type PreviewSpec, previewSpec } from '#src/features/results/model/preview-spec.ts';
import { resultPrompt } from '#src/features/results/model/result-prompt.ts';
import { resultReferences } from '#src/features/results/model/result-references.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { perCall } from '#src/shared/lib/per-call.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { Results, type ResultStore } from '#src/shared/model/result-store.ts';
import { ASSET_TYPE_AND_SIZE_KEYS } from '#src/shared/model/stored-asset.ts';

/**
 * The services the preview use cases work with.
 */
interface PreviewDependencies {
  readonly generationAccess: (typeof GenerationAccess)['Service'];
  readonly renderer: PreviewRenderer;
  readonly results: ResultStore;
  readonly storedResult: (typeof StoredResult)['Service'];
}

/**
 * The oriented dimensions of an original, inspected once and then cached next to its previews.
 */
const imageInfo = Effect.fn('Previews.imageInfo')(function* ({ renderer, results, storedResult }: PreviewDependencies, ready: ReadyResult) {
  const { ref } = ready.generation;
  const saved = yield* results.previewInfo(ref, PREVIEW_VERSION);

  if (Option.isSome(saved)) {
    return saved.value;
  }

  const dimensions = yield* renderer.inspect(ready.bytes);
  yield* storedResult.store(
    DerivedFileSchema.cases.PreviewInfo.make({
      dimensions,
      ref,
      version: PREVIEW_VERSION,
    }),
  );

  return dimensions;
});

/**
 * Renders a preview from the stored original and caches it, unless the generation was deleted while rendering. A
 * request that waited for the codec while another one rendered the same preview finds it cached and renders nothing.
 */
const renderAndCachePreview = Effect.fnUntraced(function* ({ renderer, results, storedResult }: PreviewDependencies, ready: ReadyResult, spec: PreviewSpec) {
  const isMissing = Effect.map(results.getPreview(ready.generation.ref, spec.key), Option.isNone);
  const rendered = yield* renderer.render(ready.bytes, spec, isMissing);

  if (Option.isNone(rendered)) {
    return;
  }

  const image = rendered.value;
  yield* storedResult.store(
    DerivedFileSchema.cases.Preview.make({
      image,
      key: spec.key,
      ref: ready.generation.ref,
    }),
  );
});

/**
 * Builds the operation that describes a finished generation for its detail page: its stored image's type, size and
 * dimensions, the prompt it was generated from with its layout rows apart, the reference images it was submitted with
 * and where it comes from and belongs.
 */
const resultInfoOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.resultInfo')(function* (ref: GenerationRef) {
    const ready = yield* dependencies.storedResult.ready(ref);
    const dimensions = yield* imageInfo(dependencies, ready);

    return {
      ...ref,
      ...Struct.pick(ready.asset, ASSET_TYPE_AND_SIZE_KEYS),
      ...Struct.pick(ready.generation, ['favoritedAt']),
      ...dimensions,
      ...resultPrompt(ready.generation.promptDetails()),
      lineage: generationLineage(ready.generation),
      references: resultReferences(ready.generation.referenceImages),
    };
  });
};

/**
 * Builds the operation that returns the cached preview for a view and width once the user's access to the generation
 * is confirmed, rendering it from the original and caching it on first request.
 */
const imageOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.image')(function* (ref: GenerationRef, request: PreviewRequest) {
    const spec = yield* domain(() => {
      return previewSpec(request);
    });

    yield* dependencies.generationAccess.generation(ref);
    const saved = yield* dependencies.results.getPreview(ref, spec.key);

    if (Option.isSome(saved)) {
      return saved.value;
    }

    const ready = yield* dependencies.storedResult.ready(ref);
    yield* renderAndCachePreview(dependencies, ready, spec);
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
  const storedResult = yield* StoredResult;

  const dependencies = Effect.map(Effect.service(Results), (results): PreviewDependencies => {
    return {
      generationAccess,
      renderer,
      results,
      storedResult,
    };
  });

  return {
    image: perCall(dependencies, imageOperation),
    resultInfo: perCall(dependencies, resultInfoOperation),
  };
});

/**
 * Selects, renders and caches the private preview variants of finished generations.
 */
export class PreviewService extends Context.Service<PreviewService>()('@studio/site/features/results/lib/preview-service/PreviewService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
