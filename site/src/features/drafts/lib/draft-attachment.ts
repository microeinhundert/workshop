import { Effect, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { DraftAccess } from '@/features/drafts/lib/draft-access';
import { storedSize } from '@/features/drafts/lib/draft-references';
import { saveDraft } from '@/features/drafts/lib/draft-save';
import type { Composition } from '@/features/drafts/model/composition';
import type { Compositions } from '@/features/drafts/model/composition-repository';
import type { ImageRole } from '@/features/drafts/model/image-role';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { requireReferenceBudget } from '@/features/drafts/model/reference-budget';
import { domain } from '@/shared/lib/domain-effect';
import type { Attachments } from '@/shared/model/chat-images';
import { newIdentifier } from '@/shared/model/identity';
import type { Images } from '@/shared/model/image-store';
import type { AttachmentFileInput, ImageReference } from '@/shared/model/images';

/**
 * The wire-format input of an attach request: the chat file, the role it fills and, for an optional
 * reference, its key and purpose.
 */
interface AttachImageInput {
  readonly file?: AttachmentFileInput;
  readonly purpose?: string;
  readonly reference_key?: string;
  readonly role: ImageRole;
}

/**
 * An attach request with its optional reference fields defaulted to empty strings,
 * so every later step can rely on plain string values.
 */
interface AttachmentRequest {
  readonly file: AttachmentFileInput;
  readonly purpose: string;
  readonly referenceKey: string;
  readonly role: ImageRole;
}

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
 * Converts the wire-format attach input into an attachment request whose reference key
 * and purpose default to empty strings, matching what the domain guards expect.
 */
const attachmentRequest = (input: AttachImageInput): AttachmentRequest => {
  const { file, purpose = '', reference_key: referenceKey = '', role } = input;

  return { file, purpose, referenceKey, role };
};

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

  return Effect.fn('Drafts.attachImage')(function* (id: string, input: AttachImageInput) {
    const composition = yield* services.access.composition(id);
    const request = attachmentRequest(input);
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
