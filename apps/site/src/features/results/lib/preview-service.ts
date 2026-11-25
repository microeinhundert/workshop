import { Array, Context, Effect, Layer, Option, Struct } from 'effect';

import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { type ReadyResult, StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { DerivedFileSchema } from '#src/features/generations/model/derived-file.ts';
import { generationLineage } from '#src/features/generations/model/generation-lineage.ts';
import { PreviewPreparation } from '#src/features/generations/model/preview-preparation.ts';
import { requireStoredResult } from '#src/features/generations/model/stored-result-guard.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import { type PreviewRequest, type PreviewSpec, previewSpec } from '#src/features/results/model/preview-spec.ts';
import { resultPrompt } from '#src/features/results/model/result-prompt.ts';
import { resultReferences } from '#src/features/results/model/result-references.ts';
import { STANDARD_PREVIEW_REQUESTS } from '#src/features/results/model/standard-previews.ts';
import { rendersFromWorkingCopy, WORKING_COPY_REQUEST } from '#src/features/results/model/working-copy.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { perCall } from '#src/shared/lib/per-call.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Dimensions } from '#src/shared/model/images.ts';
import { memorySource } from '#src/shared/model/memory-image-source.ts';
import { Results, type ResultStore } from '#src/shared/model/result-store.ts';
import { ASSET_TYPE_AND_SIZE_KEYS, type RangeImageSource } from '#src/shared/model/stored-asset.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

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
 * A preview to render: its spec and the image it is rendered from.
 */
interface PreviewRendering {
  readonly source: RangeImageSource;
  readonly spec: PreviewSpec;
}

/**
 * Renders a preview from its source and caches it, unless the generation was deleted while rendering. A request that
 * waited for the codec while another one rendered the same preview finds it cached and renders nothing.
 */
const renderAndCachePreview = Effect.fnUntraced(function* ({ renderer, results, storedResult }: PreviewDependencies, ready: ReadyResult, { source, spec }: PreviewRendering) {
  const isMissing = Effect.map(results.getPreview(ready.generation.ref, spec.key), Option.isNone);
  const rendered = yield* renderer.render(source, spec, isMissing);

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
 * Renders and caches a preview, then reads it back from the cache.
 */
const renderedPreview = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ready: ReadyResult, rendering: PreviewRendering) {
  yield* renderAndCachePreview(dependencies, ready, rendering);
  const cached = yield* dependencies.results.getPreview(ready.generation.ref, rendering.spec.key);

  return yield* domain(() => {
    return requireStoredResult(cached);
  });
});

/**
 * The working copy of an original as a render source, rendered from the original and cached on first use.
 */
const workingCopy = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ready: ReadyResult) {
  const spec = yield* domain(() => {
    return previewSpec(WORKING_COPY_REQUEST);
  });

  const saved = yield* dependencies.results.getPreview(ready.generation.ref, spec.key);

  const copy = yield* Option.match(saved, {
    onNone: () => {
      return renderedPreview(dependencies, ready, {
        source: ready.bytes,
        spec,
      });
    },
    onSome: Effect.succeed,
  });

  const data = yield* copy.readBytes;

  return memorySource(data);
});

/**
 * What the previews of a stored result can be rendered from: its original, its dimensions and its working copy, read
 * when a preview first needs it.
 */
interface RenderSources<Failure, Requirements> {
  readonly dimensions: Dimensions;
  readonly original: RangeImageSource;
  readonly workingCopy: Effect.Effect<RangeImageSource, Failure, Requirements>;
}

/**
 * How a preview is rendered from a stored result's sources: from the working copy where that loses nothing, otherwise
 * from the original.
 */
const renderingFrom = Effect.fnUntraced(function* <Failure, Requirements>(sources: RenderSources<Failure, Requirements>, spec: PreviewSpec) {
  const rendering: PreviewRendering = {
    source: rendersFromWorkingCopy(sources.dimensions, spec) ? yield* sources.workingCopy : sources.original,
    spec,
  };

  return rendering;
});

/**
 * The sources the previews of a stored result are rendered from.
 */
const renderSources = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ready: ReadyResult) {
  const dimensions = yield* imageInfo(dependencies, ready);

  return {
    dimensions,
    original: ready.bytes,
    workingCopy: workingCopy(dependencies, ready),
  };
});

/**
 * How one preview of a stored result is rendered.
 */
const previewRendering = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ready: ReadyResult, spec: PreviewSpec) {
  const sources = yield* renderSources(dependencies, ready);

  return yield* renderingFrom(sources, spec);
});

/**
 * Whether a stored result's standard previews are cached: the last one prepared is, since preparation renders them in
 * order.
 */
const isPrepared = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ref: GenerationRef) {
  const spec = yield* domain(() => {
    return previewSpec(Array.lastNonEmpty(STANDARD_PREVIEW_REQUESTS));
  });

  const cached = yield* dependencies.results.getPreview(ref, spec.key);

  return Option.isSome(cached);
});

/**
 * Renders and caches one preview of a stored result from its sources.
 */
const prepareOne = <Failure, Requirements>(dependencies: PreviewDependencies, ready: ReadyResult, sources: RenderSources<Failure, Requirements>) => {
  return Effect.fnUntraced(function* (request: PreviewRequest) {
    const spec = yield* domain(() => {
      return previewSpec(request);
    });

    const rendering = yield* renderingFrom(sources, spec);
    yield* renderAndCachePreview(dependencies, ready, rendering);
  });
};

/**
 * Renders and caches the standard previews of a stored result, one after another, reading its working copy at most
 * once.
 */
const prepareAll = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ref: GenerationRef) {
  const ready = yield* dependencies.storedResult.ready(ref);
  const sources = yield* renderSources(dependencies, ready);
  const workingCopySource = yield* Effect.cached(sources.workingCopy);

  yield* Effect.forEach(
    STANDARD_PREVIEW_REQUESTS,
    prepareOne(dependencies, ready, {
      ...sources,
      workingCopy: workingCopySource,
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Logs that a standard preview could not be prepared, by the kind of its failure; the preview is rendered when it is
 * first requested instead.
 */
const logUnprepared = (failure: StudioFailure) => {
  return Effect.logWarning('preview_preparation_failed').pipe(
    Effect.annotateLogs({
      failure: failure._tag,
    }),
  );
};

/**
 * Builds the operation that renders and caches the standard previews of a stored result unless they are already
 * cached. It fails with no typed failure: what cannot be prepared is logged and left to the first request for it.
 */
const prepareOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.prepare')(function* (ref: GenerationRef) {
    if (yield* isPrepared(dependencies, ref)) {
      return;
    }

    yield* prepareAll(dependencies, ref);
  }, Effect.catch(logUnprepared));
};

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

    const rendering = yield* previewRendering(dependencies, ready, spec);

    return yield* renderedPreview(dependencies, ready, rendering);
  });
};

/**
 * Builds the preview use cases: the detail page description, the cached preview images and their preparation.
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
    prepare: perCall(dependencies, prepareOperation),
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

  /**
   * The preparation of a freshly stored result's previews, as the generation checks ask for it.
   */
  static readonly preparationLayerNoDeps = Layer.effect(
    PreviewPreparation,
    PreviewService.useSync((previews) => {
      return PreviewPreparation.of({
        prepare: previews.prepare,
      });
    }),
  );
}
