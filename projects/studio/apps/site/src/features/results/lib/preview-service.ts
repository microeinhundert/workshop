import { Array, Context, Effect, Layer, Option, Struct } from 'effect';

import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { type ReadyResult, StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { DerivedFileSchema } from '#src/features/generations/model/derived-file.ts';
import { generationLineage } from '#src/features/generations/model/generation-lineage.ts';
import type { Generations } from '#src/features/generations/model/generation-repository.ts';
import { PreviewPreparation } from '#src/features/generations/model/preview-preparation.ts';
import { requireStoredResult } from '#src/features/generations/model/stored-result-guard.ts';
import { cachedPreview, type PreviewSlot, renderedPreview, renderIfMissing } from '#src/features/results/lib/preview-cache.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import { type PreviewRequest, type PreviewSpec, requirePreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { resultPrompt } from '#src/features/results/model/result-prompt.ts';
import { resultReferences } from '#src/features/results/model/result-references.ts';
import { STANDARD_PREVIEW_REQUESTS } from '#src/features/results/model/standard-previews.ts';
import { rendersFromWorkingCopy, WORKING_COPY_REQUEST } from '#src/features/results/model/working-copy.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ignoreCauseLogged } from '#src/shared/lib/logged-failures.ts';
import { perCall } from '#src/shared/lib/per-call.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import { memorySource } from '#src/shared/model/memory-image-source.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import { Results, type ResultStore } from '#src/shared/model/result-store.ts';
import { sceneCreditField } from '#src/shared/model/scene-credit.ts';
import { ASSET_TYPE_AND_SIZE_KEYS, type RangeImageSource, type StoredAsset } from '#src/shared/model/stored-asset.ts';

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
 * The cache slot of one preview of a ready result, rendered from the given source.
 */
const resultSlot = ({ renderer, results, storedResult }: PreviewDependencies, ready: ReadyResult, { source, spec }: PreviewRendering): PreviewSlot<StoredAsset, ImageBytes, Compositions | Generations | Results> => {
  const { ref } = ready.generation;

  return {
    cached: results.getPreview(ref, spec.key),
    render: (isMissing: Operation<boolean>) => {
      return renderer.render(source.read(0, source.size), spec, isMissing);
    },
    requireStored: requireStoredResult,
    store: (image: ImageBytes) => {
      return storedResult.store(
        DerivedFileSchema.cases.Preview.make({
          image,
          key: spec.key,
          ref,
        }),
      );
    },
  };
};

/**
 * The working copy of an original as a render source, rendered from the original and cached on first use.
 */
const workingCopy = Effect.fnUntraced(function* (dependencies: PreviewDependencies, ready: ReadyResult) {
  const spec = yield* domain(() => {
    return requirePreviewSpec(WORKING_COPY_REQUEST);
  });

  const copy = yield* cachedPreview(
    resultSlot(dependencies, ready, {
      source: ready.bytes,
      spec,
    }),
  );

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
    return requirePreviewSpec(Array.lastNonEmpty(STANDARD_PREVIEW_REQUESTS));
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
      return requirePreviewSpec(request);
    });

    const rendering = yield* renderingFrom(sources, spec);
    yield* renderIfMissing(resultSlot(dependencies, ready, rendering));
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
 * Builds the operation that renders and caches the standard previews of a stored result unless they are already
 * cached. It fails with no typed failure: what cannot be prepared, a defect included, is logged as
 * `preview_preparation_failed` (a defect is also reported) and left to the first request for it, so the call that
 * stored the result answers without the preview.
 */
const prepareOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.prepare')(
    function* (ref: GenerationRef) {
      if (yield* isPrepared(dependencies, ref)) {
        return;
      }

      yield* prepareAll(dependencies, ref);
    },
    ignoreCauseLogged(Effect.logWarning('preview_preparation_failed')),
  );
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
      ...sceneCreditField(ready.generation.input?.scene),
    };
  });
};

/**
 * A preview to serve: the generation, its spec and how its stored result is read when the preview has to be rendered.
 */
interface WantedPreview<Failure, Requirements> {
  readonly readReady: Effect.Effect<ReadyResult, Failure, Requirements>;
  readonly ref: GenerationRef;
  readonly spec: PreviewSpec;
}

/**
 * The cached preview of a result, or the preview rendered from the stored result the wanted preview reads and cached.
 */
const previewOf = Effect.fnUntraced(function* <Failure, Requirements>(dependencies: PreviewDependencies, { readReady, ref, spec }: WantedPreview<Failure, Requirements>) {
  const saved = yield* dependencies.results.getPreview(ref, spec.key);

  if (Option.isSome(saved)) {
    return saved.value;
  }

  const ready = yield* readReady;
  const rendering = yield* previewRendering(dependencies, ready, spec);

  return yield* renderedPreview(resultSlot(dependencies, ready, rendering));
});

/**
 * Builds the operation that returns the cached preview for a view and width once the user's access to the generation
 * is confirmed, rendering it from the original and caching it on first request.
 */
const imageOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.image')(function* (ref: GenerationRef, request: PreviewRequest) {
    const spec = yield* domain(() => {
      return requirePreviewSpec(request);
    });

    yield* dependencies.generationAccess.generation(ref);

    return yield* previewOf(dependencies, {
      readReady: dependencies.storedResult.ready(ref),
      ref,
      spec,
    });
  });
};

/**
 * Builds the operation that returns the cached preview for a view and width of a stored result its caller already
 * holds, which confirmed the user's access to it, so the result's records are read once however cold the cache is.
 */
const imageOfReadyOperation = (dependencies: PreviewDependencies) => {
  return Effect.fn('Previews.imageOfReady')(function* (ready: ReadyResult, request: PreviewRequest) {
    const spec = yield* domain(() => {
      return requirePreviewSpec(request);
    });

    return yield* previewOf(dependencies, {
      readReady: Effect.succeed(ready),
      ref: ready.generation.ref,
      spec,
    });
  });
};

/**
 * Builds the preview use cases: the detail page description, the cached preview images and their preparation.
 */
const make = Effect.gen(function* () {
  const generationAccess = yield* GenerationAccess;
  const previewImages = yield* PreviewImages;
  const storedResult = yield* StoredResult;

  const dependencies = Effect.map(Effect.service(Results), (results): PreviewDependencies => {
    return {
      generationAccess,
      renderer: previewImages,
      results,
      storedResult,
    };
  });

  return {
    image: perCall(dependencies, imageOperation),
    imageOfReady: perCall(dependencies, imageOfReadyOperation),
    prepare: perCall(dependencies, prepareOperation),
    resultInfo: perCall(dependencies, resultInfoOperation),
  };
});

/**
 * Selects, renders and caches the private preview variants of finished generations.
 */
export class PreviewService extends Context.Service<PreviewService>()('@microeinhundert/studio-site/features/results/lib/preview-service/PreviewService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);

  /**
   * The preparation of a freshly stored result's previews, as the generation checks ask for it.
   */
  static readonly preparationLayerNoDeps = Layer.effect(
    PreviewPreparation,
    PreviewService.useSync((preview) => {
      return PreviewPreparation.of({
        prepare: preview.prepare,
      });
    }),
  );
}
