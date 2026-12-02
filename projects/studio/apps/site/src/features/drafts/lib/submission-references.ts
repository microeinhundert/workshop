import { Effect, Record, Ref, Tuple } from 'effect';

import { loadStoredAsset } from '#src/features/drafts/lib/draft-references.ts';
import { hasExifSegment } from '#src/features/drafts/model/exif-segment.ts';
import type { ImageNormalizer } from '#src/features/drafts/model/image-normalizer.ts';
import type { Images } from '#src/features/drafts/model/image-store.ts';
import { requireReferenceBudget } from '#src/features/drafts/model/reference-budget.ts';
import type { ReferenceImages } from '#src/features/drafts/model/reference-images.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { ImageReference } from '#src/shared/model/images.ts';
import { assetOfBytes, type StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * The format every image reaches the provider in.
 */
const PROVIDER_MIME = 'image/jpeg';

/**
 * The collaborators loading the submitted references needs: the user's image store and the normalizer.
 */
interface SubmissionReferenceServices {
  readonly images: Images['Service'];
  readonly normalizer: ImageNormalizer['Service'];
}

/**
 * The asset the provider is sent for a stored image: an upright JPEG (one without an EXIF segment, as every normalized
 * upload is) as it is, without another decode, and any other image normalized into an upright JPEG held in memory,
 * leaving the stored original as it is.
 */
const providerAsset = Effect.fnUntraced(function* (normalizer: SubmissionReferenceServices['normalizer'], asset: StoredAsset) {
  const data = yield* asset.readBytes;

  if (asset.mime === PROVIDER_MIME && !hasExifSegment(data)) {
    return assetOfBytes(data, PROVIDER_MIME);
  }

  const normalized = yield* normalizer.normalize({
    data,
    mime: asset.mime,
  });

  return assetOfBytes(normalized, PROVIDER_MIME);
});

/**
 * Loads one reference as the provider is sent it, recording the type and size of the bytes it sends, and adds that
 * size to the running total, failing as soon as the total exceeds the combined reference budget.
 */
const loadSubmittedReference = Effect.fnUntraced(function* (services: SubmissionReferenceServices, sentSize: Ref.Ref<number>, [role, reference]: readonly [string, ImageReference]) {
  const stored = yield* loadStoredAsset(services.images, reference);
  const asset = yield* providerAsset(services.normalizer, stored);

  const totalSize = yield* Ref.updateAndGet(sentSize, (size) => {
    return size + asset.size;
  });

  yield* domain(() => {
    return requireReferenceBudget(totalSize);
  });

  return Tuple.make(role, {
    ...reference,
    asset,
    mime: asset.mime,
    size: asset.size,
  });
});

/**
 * Builds the operation that loads every reference of a draft as the provider is sent it, in generation order, failing
 * as soon as the bytes to send exceed the combined reference budget, before any further image is normalized.
 */
export const loadSubmissionReferences = (services: SubmissionReferenceServices) => {
  return Effect.fn('Drafts.loadSubmissionReferences')(function* (references: ReferenceImages) {
    const sentSize = yield* Ref.make(0);

    const loadedEntries = yield* Effect.forEach(
      references.entries(),
      (entry) => {
        return loadSubmittedReference(services, sentSize, entry);
      },
      {
        concurrency: 1,
      },
    );

    return Record.fromEntries(loadedEntries);
  });
};
