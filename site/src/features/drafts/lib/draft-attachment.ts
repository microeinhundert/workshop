import { Effect, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { DraftAccess } from '@/features/drafts/lib/draft-access';
import { storedSize } from '@/features/drafts/lib/draft-references';
import { saveDraft } from '@/features/drafts/lib/draft-save';
import type { AttachmentRequest } from '@/features/drafts/model/attachment-request';
import type { Attachments } from '@/features/drafts/model/chat-images';
import type { Composition } from '@/features/drafts/model/composition';
import type { Compositions } from '@/features/drafts/model/composition-repository';
import type { Images } from '@/features/drafts/model/image-store';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { requireReferenceBudget } from '@/features/drafts/model/reference-budget';
import { domain } from '@/shared/lib/domain-effect';
import { newIdentifier } from '@/shared/model/identifiers';
import type { ImageReference } from '@/shared/model/images';

/**
 * The collaborators attaching an image needs: draft access, the chat attachments, the user's repositories and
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
 * Places a stored image on the draft, either in its primary slot or as an optional
 * reference under the requested key and purpose.
 */
const placeImage = (composition: Composition, request: AttachmentRequest, image: ImageReference) => {
  if (request.role === 'reference') {
    return composition.attachReference(request.referenceKey, request.purpose, image);
  }

  return Result.succeed(composition.attach(request.role, image));
};

/**
 * Downloads the attached file and validates it as an image upload for the requested role.
 */
const downloadImage = Effect.fnUntraced(function* (attachments: AttachmentServices['attachments'], request: AttachmentRequest) {
  const bytes = yield* attachments.download(request.file);

  return yield* domain(() => {
    return ImageUpload.make({ role: request.role, ...bytes });
  });
});

/**
 * Stores a validated upload under a fresh image id and returns the reference the draft keeps.
 */
const storeImage = Effect.fnUntraced(function* (services: AttachmentServices, image: ImageUpload) {
  const imageId = yield* newIdentifier(services.random);
  yield* services.images.put(imageId, image);

  return image.reference(imageId);
});

/**
 * Builds the operation that downloads a chat attachment, checks it against the combined
 * reference budget, stores it and places it on the draft.
 */
export const attachDraftImage = (services: AttachmentServices) => {
  const save = saveDraft(services);

  return Effect.fn('Drafts.attachImage')(function* (request: AttachmentRequest) {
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
