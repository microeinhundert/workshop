import { Effect, Predicate } from 'effect';

import { loadStoredAsset, previewAsset, type PreviewServices } from '#src/features/drafts/lib/draft-references.ts';
import { CARD_THUMBNAIL } from '#src/features/drafts/model/reference-preview.ts';
import { optionalCauseLogged } from '#src/shared/lib/logged-failures.ts';
import type { ImageReference } from '#src/shared/model/images.ts';

/**
 * The references of a draft's scene and person, as the view the tool already holds carries them.
 */
export interface ThumbnailReferences {
  readonly person: ImageReference | undefined;
  readonly scene: ImageReference | undefined;
}

/**
 * Reads the cached thumbnail of a stored reference, or renders and caches it from the stored image.
 */
const thumbnailBytes = Effect.fnUntraced(function* (services: PreviewServices, reference: ImageReference) {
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
 * The thumbnail of one attached image. A thumbnail that cannot be prepared, whatever the cause (a typed failure or a
 * defect, which is also reported to the error reporters), is logged and left out: it never fails the call that already
 * wrote, and the card still shows the draft without it.
 */
const thumbnailOf = (services: PreviewServices, reference: ImageReference | undefined) => {
  if (Predicate.isUndefined(reference)) {
    return Effect.succeedNone;
  }

  return thumbnailBytes(services, reference).pipe(optionalCauseLogged(Effect.logWarning('draft_thumbnail_unavailable')));
};

/**
 * Builds the operation that prepares the thumbnails of a draft's scene and person, which its card shows in the chat,
 * from the references of the view the tool already holds: it reads no composition.
 */
export const draftThumbnails = (services: PreviewServices) => {
  return Effect.fn('Drafts.thumbnails')(function* (references: ThumbnailReferences) {
    return {
      person: yield* thumbnailOf(services, references.person),
      scene: yield* thumbnailOf(services, references.scene),
    };
  });
};
