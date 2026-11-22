import { Effect, Match, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { storedSize } from '#src/features/drafts/lib/draft-references.ts';
import { saveDraft } from '#src/features/drafts/lib/draft-save.ts';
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
const placeImage = (composition: Composition, request: ImageAttachment, image: ImageReference) => {
  return Match.value(request.role).pipe(
    Match.when('reference', () => {
      return composition.attachReference(request.referenceKey, request.purpose, image);
    }),
    Match.orElse((role) => {
      return Result.succeed(composition.attach(role, image));
    }),
  );
};

/**
 * Downloads the attached chat file or web image and validates it as an image upload for the requested role.
 */
const downloadImage = Effect.fnUntraced(function* (attachments: AttachmentServices['attachments'], request: ImageAttachment) {
  const bytes = yield* attachments.download(request);

  return yield* domain(() => {
    return ImageUpload.make({
      role: request.role,
      ...bytes,
    });
  });
});

/**
 * Stores a validated upload under a fresh image id and returns the reference the draft keeps.
 */
const storeImage = Effect.fnUntraced(function* (services: AttachmentServices, image: ImageUpload) {
  const imageId = yield* newId(ImageIdSchema, services.random);
  yield* services.images.put(imageId, image);

  return image.reference(imageId);
});

/**
 * Builds the operation that downloads a chat attachment or web image, checks it against the combined
 * reference budget, stores it and places it on the draft.
 */
export const attachDraftImage = (services: AttachmentServices) => {
  const save = saveDraft(services);

  return Effect.fn('Drafts.attachImage')(function* (request: ImageAttachment) {
    const composition = yield* services.access.composition(request.draftId);
    yield* domain(() => {
      return composition.validateAttachment(request.role, request.referenceKey, request.purpose);
    });
    const image = yield* downloadImage(services.attachments, request);
    const totalSize = yield* storedSize(services.images, composition.referenceImages.keptAfterAttaching(request.role, request.referenceKey), image.data.length);
    yield* Effect.fromResult(requireReferenceBudget(totalSize));
    const reference = yield* storeImage(services, image);

    const placed = yield* domain(() => {
      return placeImage(composition, request, reference);
    });

    return yield* save(placed);
  });
};
