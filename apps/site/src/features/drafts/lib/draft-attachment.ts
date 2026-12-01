import { Effect, Match, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { storedSize } from '#src/features/drafts/lib/draft-references.ts';
import { changeDraft } from '#src/features/drafts/lib/draft-save.ts';
import type { AttachmentRequest, WebAttachmentRequest } from '#src/features/drafts/model/attachment-request.ts';
import type { Attachments } from '#src/features/drafts/model/chat-images.ts';
import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { Images } from '#src/features/drafts/model/image-store.ts';
import { ImageUpload } from '#src/features/drafts/model/image-upload.ts';
import { requireReferenceBudget } from '#src/features/drafts/model/reference-budget.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ImageIdSchema, newId } from '#src/shared/model/identifiers.ts';
import type { ImageReference } from '#src/shared/model/images.ts';

/**
 * The collaborators attaching an image needs: draft access, the image downloads, the user's repositories and
 * randomness for fresh image ids.
 */
interface AttachmentServices {
  readonly access: DraftAccess['Service'];
  readonly attachments: Attachments['Service'];
  readonly compositions: Compositions['Service'];
  readonly images: Images['Service'];
  readonly random: SecureRandom.SecureRandom['Service'];
}

/**
 * An attach request for a native chat file or a public web image.
 */
type ImageAttachment = AttachmentRequest | WebAttachmentRequest;

/**
 * Places a stored image on the draft, either in its primary slot or as an optional
 * reference under the requested key and purpose.
 */
const requirePlacedImage = (composition: Composition, request: ImageAttachment, image: ImageReference) => {
  return Match.value(request.role).pipe(
    Match.when('reference', () => {
      return composition.requireAttachedReference(request.referenceKey, request.purpose, image);
    }),
    Match.whenOr('person', 'scene', (role) => {
      return Result.succeed(composition.attach(role, image));
    }),
    Match.exhaustive,
  );
};

/**
 * Downloads the attached chat file or web image and validates it as an image upload for the requested role.
 */
const downloadImage = Effect.fnUntraced(function* (attachments: AttachmentServices['attachments'], request: ImageAttachment) {
  const bytes = yield* attachments.download(request);

  return yield* domain(() => {
    return ImageUpload.requireImageUpload({
      role: request.role,
      ...bytes,
    });
  });
});

/**
 * A downloaded upload about to be placed: the request it answers, its size in bytes, the reference the draft will
 * keep and the effect that stores its bytes.
 */
interface PendingUpload<Failure, Requirements> {
  readonly reference: ImageReference;
  readonly request: ImageAttachment;
  readonly size: number;
  readonly store: Effect.Effect<void, Failure, Requirements>;
}

/**
 * Downloads the upload and gives it a fresh image id; its bytes are stored at most once, and only when asked to.
 */
const pendingUpload = Effect.fnUntraced(function* (services: AttachmentServices, request: ImageAttachment) {
  const image = yield* downloadImage(services.attachments, request);
  const imageId = yield* newId(ImageIdSchema, services.random);
  const store = yield* Effect.cached(services.images.put(imageId, image));

  return {
    reference: image.reference(imageId),
    request,
    size: image.data.length,
    store,
  };
});

/**
 * Places the upload on the draft as it is now, once the references it would keep leave room for it; its bytes are
 * stored only for a draft that takes it.
 */
const placeUpload = <Failure, Requirements>(services: AttachmentServices, { reference, request, size, store }: PendingUpload<Failure, Requirements>) => {
  return Effect.fnUntraced(function* (current: Composition) {
    const totalSize = yield* storedSize(services.images, current.referenceImages.keptAfterAttaching(request.role, request.referenceKey), size);
    yield* domain(() => {
      return requireReferenceBudget(totalSize);
    });

    const placed = yield* domain(() => {
      return requirePlacedImage(current, request, reference);
    });

    yield* store;

    return placed;
  });
};

/**
 * Builds the operation that downloads a chat attachment or web image, checks it against the combined
 * reference budget, stores it and places it on the draft.
 */
export const attachDraftImage = (services: AttachmentServices) => {
  const change = changeDraft(services);

  return Effect.fn('Drafts.attachImage')(function* (request: ImageAttachment) {
    const composition = yield* services.access.composition(request.draftId);
    yield* domain(() => {
      return composition.requireValidAttachment(request.role, request.referenceKey, request.purpose);
    });
    const upload = yield* pendingUpload(services, request);

    // The download is read-only; storing the bytes and placing them on the draft finish despite a disconnect.
    return yield* Effect.uninterruptible(change(request.draftId, placeUpload(services, upload)));
  });
};
