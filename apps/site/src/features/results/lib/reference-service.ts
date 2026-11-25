import { Context, Effect, Layer, Option, Struct } from 'effect';

import { Images, type ImageStore } from '#src/features/drafts/model/image-store.ts';
import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import { type PreviewRequest, type PreviewSpec, previewSpec } from '#src/features/results/model/preview-spec.ts';
import { type ReferenceAddress, requireReferenceImage, requireStoredReference } from '#src/features/results/model/result-references.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { perCall } from '#src/shared/lib/per-call.ts';
import { GENERATION_REF_KEYS, type ImageId } from '#src/shared/model/identifiers.ts';
import type { RangeImageSource } from '#src/shared/model/stored-asset.ts';

/**
 * The services the reference image use cases work with.
 */
interface ReferenceDependencies {
  readonly generationAccess: (typeof GenerationAccess)['Service'];
  readonly images: ImageStore;
  readonly renderer: PreviewRenderer;
}

/**
 * The stored image of a generation's reference, once the user's access to the generation is confirmed.
 */
const referenceImageId = Effect.fnUntraced(function* ({ generationAccess }: ReferenceDependencies, address: ReferenceAddress) {
  const generation = yield* generationAccess.generation(Struct.pick(address, GENERATION_REF_KEYS));

  return yield* domain(() => {
    return requireReferenceImage(generation.referenceImages, address.imageNumber);
  });
});

/**
 * A reference image's stored original, failing as not found when storage no longer holds it.
 */
const storedOriginal = Effect.fnUntraced(function* (images: ImageStore, id: ImageId) {
  const found = yield* images.get(id);

  return yield* domain(() => {
    return requireStoredReference(found);
  });
});

/**
 * Bytes held in memory as the ranged source the preview renderer reads.
 */
const memorySource = (data: Uint8Array): RangeImageSource => {
  return {
    read: (offset, length) => {
      return Effect.succeed(data.subarray(offset, offset + length));
    },
    size: data.length,
  };
};

/**
 * Renders a preview of a reference image from its original and caches it. A request that waited for the codec while
 * another one rendered the same preview finds it cached and renders nothing.
 */
const renderAndCachePreview = Effect.fnUntraced(function* ({ images, renderer }: ReferenceDependencies, id: ImageId, spec: PreviewSpec) {
  const original = yield* storedOriginal(images, id);
  const data = yield* original.readBytes;
  const isMissing = Effect.map(images.getPreview(id, spec.key), Option.isNone);
  const rendered = yield* renderer.render(memorySource(data), spec, isMissing);

  if (Option.isSome(rendered)) {
    yield* images.putPreview(id, spec.key, rendered.value);
  }
});

/**
 * Builds the operation that returns the cached preview of a generation's reference image for a view and width,
 * rendering it from the original and caching it on first request. An uploaded image is never replaced, so its
 * previews stay current for good.
 */
const imageOperation = (dependencies: ReferenceDependencies) => {
  return Effect.fn('References.image')(function* (address: ReferenceAddress, request: PreviewRequest) {
    const spec = yield* domain(() => {
      return previewSpec(request);
    });

    const id = yield* referenceImageId(dependencies, address);
    const saved = yield* dependencies.images.getPreview(id, spec.key);

    if (Option.isSome(saved)) {
      return saved.value;
    }

    yield* renderAndCachePreview(dependencies, id, spec);
    const cached = yield* dependencies.images.getPreview(id, spec.key);

    return yield* domain(() => {
      return requireStoredReference(cached);
    });
  });
};

/**
 * Builds the operation that returns the stored original of a generation's reference image, as it was uploaded.
 */
const downloadOperation = (dependencies: ReferenceDependencies) => {
  return Effect.fn('References.download')(function* (address: ReferenceAddress) {
    const id = yield* referenceImageId(dependencies, address);

    return yield* storedOriginal(dependencies.images, id);
  });
};

/**
 * Builds the reference image use cases: the cached previews and the original downloads.
 */
const make = Effect.gen(function* () {
  const generationAccess = yield* GenerationAccess;
  const renderer = yield* PreviewImages;

  const dependencies = Effect.map(Effect.service(Images), (images): ReferenceDependencies => {
    return {
      generationAccess,
      images,
      renderer,
    };
  });

  return {
    download: perCall(dependencies, downloadOperation),
    image: perCall(dependencies, imageOperation),
  };
});

/**
 * Serves the reference images a generation was submitted with to the generation's owner: previews rendered from
 * them and their originals.
 */
export class ReferenceService extends Context.Service<ReferenceService>()('@studio/site/features/results/lib/reference-service/ReferenceService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
