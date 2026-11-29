import { Context, Effect, Layer, Struct } from 'effect';

import { Images, type ImageStore } from '#src/features/drafts/model/image-store.ts';
import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { cachedPreview, type PreviewSlot } from '#src/features/results/lib/preview-cache.ts';
import { PreviewImages, type PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import { type PreviewRequest, type PreviewSpec, previewSpec } from '#src/features/results/model/preview-spec.ts';
import { type ReferenceAddress, requireReferenceImage, requireStoredReference } from '#src/features/results/model/result-references.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { perCall } from '#src/shared/lib/per-call.ts';
import { GENERATION_REF_KEYS, type ImageId } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';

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
 * The whole stored original of a reference image: nothing touches storage until the operation runs, which the renderer
 * does once it holds the codec permit.
 */
const originalBytes = (images: ImageStore, id: ImageId) => {
  return Effect.flatMap(storedOriginal(images, id), Struct.get('readBytes'));
};

/**
 * The cache slot of one preview of a stored reference, rendered from its upload.
 */
const referenceSlot = ({ images, renderer }: ReferenceDependencies, id: ImageId, spec: PreviewSpec): PreviewSlot<StoredAsset, ImageBytes, never> => {
  return {
    cached: images.getPreview(id, spec.key),
    render: (isMissing: Operation<boolean>) => {
      return renderer.render(originalBytes(images, id), spec, isMissing);
    },
    requireStored: requireStoredReference,
    store: (image: ImageBytes) => {
      return images.putPreview(id, spec.key, image);
    },
  };
};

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

    return yield* cachedPreview(referenceSlot(dependencies, id, spec));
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
