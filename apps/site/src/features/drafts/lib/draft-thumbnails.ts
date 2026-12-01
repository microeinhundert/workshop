import { Effect, Predicate } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { loadStoredAsset, previewAsset, type PreviewServices } from '#src/features/drafts/lib/draft-references.ts';
import type { DraftAddressSchema } from '#src/features/drafts/model/draft-views.ts';
import { CARD_THUMBNAIL } from '#src/features/drafts/model/reference-preview.ts';
import { logFailure } from '#src/shared/lib/logged-failures.ts';
import type { ImageReference } from '#src/shared/model/images.ts';

/**
 * What the thumbnails of a draft need: the services that preview a reference and the access that finds the draft.
 */
export interface ThumbnailServices extends PreviewServices {
  readonly access: DraftAccess['Service'];
}

/**
 * Reads the cached thumbnail of a stored reference, or renders and caches it from the stored image.
 */
const thumbnailBytes = Effect.fnUntraced(function* (services: ThumbnailServices, reference: ImageReference) {
  const thumbnail = yield* previewAsset(services, CARD_THUMBNAIL, {
    id: reference.id,
    original: loadStoredAsset(services.images, reference),
  });

  return {
    data: yield* thumbnail.readBytes,
    mime: thumbnail.mime,
  };
});

/**
 * The thumbnail of one attached image. A thumbnail that cannot be prepared is logged and left out: the card still shows
 * the draft without it.
 */
const thumbnailOf = (services: ThumbnailServices, reference: ImageReference | undefined) => {
  if (Predicate.isUndefined(reference)) {
    return Effect.succeedNone;
  }

  return thumbnailBytes(services, reference).pipe(Effect.tapError(logFailure(Effect.logWarning('draft_thumbnail_unavailable'))), Effect.option);
};

/**
 * Builds the operation that prepares the thumbnails of the addressed draft's scene and person, which its card shows in
 * the chat.
 */
export const draftThumbnails = (services: ThumbnailServices) => {
  return Effect.fn('Drafts.thumbnails')(function* (address: typeof DraftAddressSchema.Type) {
    const { person, scene } = yield* services.access.composition(address.draftId);

    return {
      person: yield* thumbnailOf(services, person),
      scene: yield* thumbnailOf(services, scene),
    };
  });
};
