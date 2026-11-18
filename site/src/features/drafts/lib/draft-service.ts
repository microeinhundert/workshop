import { Array, Context, DateTime, Effect, Layer, Record, Ref, Result, Schema } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { Composition, type CompositionChanges } from '@/features/drafts/model/composition';
import { requireImageRole } from '@/features/drafts/model/guards';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { Compositions } from '@/features/drafts/model/ports';
import { requireReferenceBudget, requireStoredReference } from '@/features/drafts/model/reference-guards';
import type { ReferenceImages } from '@/features/drafts/model/reference-images';
import { domain, perCall } from '@/shared/lib/effects';
import { textOr } from '@/shared/lib/text';
import { OperationError } from '@/shared/model/errors';
import { newIdentifier } from '@/shared/model/identity';
import { Attachments, Credentials, Images } from '@/shared/model/ports';
import type { AttachmentFileInput, ImageReference, ImageRole } from '@/shared/model/schemas';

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
 * Resolves the services the draft use cases share once, when the service layer is built.
 */
const DRAFT_SERVICES = Effect.gen(function* () {
  return {
    access: yield* DraftAccess,
    attachments: yield* Attachments,
    random: yield* SecureRandom.SecureRandom,
  };
});

/**
 * Resolves the signed-in user's repositories from the calling request.
 */
const DRAFT_PORTS = Effect.gen(function* () {
  return {
    compositions: yield* Compositions,
    credentials: yield* Credentials,
    images: yield* Images,
  };
});

/**
 * The services and request ports every draft operation receives as one plain dependencies object.
 */
type DraftDependencies = Effect.Success<typeof DRAFT_PORTS> & Effect.Success<typeof DRAFT_SERVICES>;

/**
 * The wire form of a draft: its stored fields as plain data.
 */
const encodeComposition = (composition: Composition) => {
  return Schema.encodeEffect(Composition)(composition).pipe(
    Effect.mapError((cause) => {
      return OperationError.make({ cause, message: 'Studio could not present the draft' });
    }),
  );
};

/**
 * Converts the wire-format attach input into an attachment request whose reference key
 * and purpose default to empty strings, matching what the domain guards expect.
 */
const attachmentRequest = (input: AttachImageInput): AttachmentRequest => {
  const { file, purpose = '', reference_key: referenceKey = '', role } = input;

  return { file, purpose, referenceKey, role };
};

/**
 * Checks that the requested role is valid and, for optional references, that the key and
 * purpose fit the draft before any bytes are downloaded.
 */
const requireAttachableImage = (composition: Composition, request: AttachmentRequest) => {
  return Result.gen(function* () {
    yield* requireImageRole(request.role);

    if (request.role === 'reference') {
      yield* composition.validateReferenceAttachment(request.referenceKey, request.purpose);
    }
  });
};

/**
 * Lists the references that stay on the draft after the attachment replaces the image in
 * the same primary slot or under the same optional reference key.
 */
const retainedReferences = (references: ReferenceImages, request: AttachmentRequest) => {
  return Array.filter(references.entries(), ([slot, reference]) => {
    const isReplaced = slot === request.role || (request.role === 'reference' && reference.key === request.referenceKey);

    return !isReplaced;
  });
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
 * Loads the stored metadata of a referenced image and fails when the image has vanished,
 * so a draft never points at missing bytes.
 */
const loadStoredAsset = Effect.fnUntraced(function* (images: DraftDependencies['images'], reference: ImageReference) {
  const found = yield* images.get(reference.id);

  return yield* Effect.fromResult(requireStoredReference(found));
});

/**
 * Adds the stored sizes of the given references to an initial size, which lets an upload
 * be checked against the combined reference budget before it is stored.
 */
const storedSize = (images: DraftDependencies['images'], entries: readonly (readonly [string, ImageReference])[], initialSize: number) => {
  return Effect.reduce(
    entries,
    () => {
      return initialSize;
    },
    (totalSize, [, reference]) => {
      return Effect.gen(function* () {
        const asset = yield* loadStoredAsset(images, reference);

        return totalSize + asset.size;
      });
    },
  );
};

/**
 * Downloads the attached file and validates it as an image upload for the requested role.
 */
const downloadImage = Effect.fnUntraced(function* (attachments: DraftDependencies['attachments'], request: AttachmentRequest) {
  const bytes = yield* attachments.download(request.file);

  return yield* domain(() => {
    return ImageUpload.make({ role: request.role, ...bytes });
  });
});

/**
 * Stores a validated upload under a fresh image id and returns the reference the draft keeps.
 */
const storeImage = Effect.fnUntraced(function* (dependencies: DraftDependencies, image: ImageUpload) {
  const imageId = yield* newIdentifier(dependencies.random);
  yield* dependencies.images.put(imageId, image);

  return image.reference(imageId);
});

/**
 * Loads one role's reference with its stored asset and adds its size to the running total, failing once the
 * total exceeds the combined reference budget.
 */
const loadBudgetedReference = Effect.fnUntraced(function* (images: DraftDependencies['images'], totalSize: Ref.Ref<number>, [role, reference]: readonly [string, ImageReference]) {
  const asset = yield* loadStoredAsset(images, reference);

  const loadedSize = yield* Ref.updateAndGet(totalSize, (size) => {
    return size + asset.size;
  });

  yield* Effect.fromResult(requireReferenceBudget(loadedSize));

  return [role, { ...reference, asset }] as const;
});

/**
 * Builds the operation that loads every reference of a draft with its stored asset,
 * failing as soon as the running total exceeds the combined reference budget.
 */
const loadDraftReferences = (images: DraftDependencies['images']) => {
  return Effect.fn('Drafts.loadReferences')(function* (references: ReferenceImages) {
    const totalSize = yield* Ref.make(0);

    const loadedEntries = yield* Effect.forEach(
      references.entries(),
      (entry) => {
        return loadBudgetedReference(images, totalSize, entry);
      },
      { concurrency: 1 },
    );

    return Record.fromEntries(loadedEntries);
  });
};

/**
 * Builds the operation that stamps a draft with the current time, persists it and returns
 * its wire representation including the reference map.
 */
const saveDraft = (dependencies: DraftDependencies) => {
  return Effect.fn('Drafts.save')(function* (composition: Composition) {
    const now = yield* DateTime.now;
    const touched = composition.touch(now);
    yield* dependencies.compositions.save(touched);
    const fields = yield* encodeComposition(touched);

    return { ...fields, reference_map: touched.referenceImages.mapping() };
  });
};

/**
 * Builds the operation that reports whether a BFL key is connected together with the
 * user's recent drafts and the draft the caller asked about; an empty or missing draft id
 * reports `null`, telling the client that no particular draft was requested.
 */
const draftStatus = (dependencies: DraftDependencies) => {
  return Effect.fn('Drafts.status')(function* (draftId?: string) {
    const connected = yield* dependencies.credentials.configured;
    const drafts = yield* dependencies.compositions.list;

    return {
      connected,
      draft_id: textOr(draftId, null),
      drafts: Array.map(drafts, (draft) => {
        return draft.summary();
      }),
    };
  });
};

/**
 * Builds the operation that starts an empty draft under a fresh id and saves it.
 */
const createDraft = (dependencies: DraftDependencies) => {
  const save = saveDraft(dependencies);

  return Effect.fn('Drafts.create')(function* () {
    const id = yield* newIdentifier(dependencies.random);
    const now = yield* DateTime.now;

    return yield* save(Composition.create(id, now));
  });
};

/**
 * Builds the operation that reads a draft together with its loaded reference images.
 */
const readDraft = (dependencies: DraftDependencies) => {
  const loadReferences = loadDraftReferences(dependencies.images);

  return Effect.fn('Drafts.read')(function* (id: string) {
    const composition = yield* dependencies.access.composition(id);
    const referenceMap = composition.referenceImages.mapping();
    const loadedImages = yield* loadReferences(composition.referenceImages);
    const fields = yield* encodeComposition(composition);

    return { ...fields, images: loadedImages, reference_map: referenceMap };
  });
};

/**
 * Builds the operation that downloads a chat attachment, checks it against the combined
 * reference budget, stores it and places it on the draft.
 */
const attachDraftImage = (dependencies: DraftDependencies) => {
  const save = saveDraft(dependencies);

  return Effect.fn('Drafts.attachImage')(function* (id: string, input: AttachImageInput) {
    const composition = yield* dependencies.access.composition(id);
    const request = attachmentRequest(input);
    yield* domain(() => {
      return requireAttachableImage(composition, request);
    });
    const image = yield* downloadImage(dependencies.attachments, request);
    const totalSize = yield* storedSize(dependencies.images, retainedReferences(composition.referenceImages, request), image.data.length);
    yield* Effect.fromResult(requireReferenceBudget(totalSize));
    const reference = yield* storeImage(dependencies, image);

    const placed = yield* domain(() => {
      return placeImage(composition, request, reference);
    });

    return yield* save(placed);
  });
};

/**
 * Builds the operation that removes an optional reference from a draft and saves it.
 */
const removeDraftReference = (dependencies: DraftDependencies) => {
  const save = saveDraft(dependencies);

  return Effect.fn('Drafts.removeReference')(function* (id: string, key: string) {
    const composition = yield* dependencies.access.composition(id);

    const revised = yield* domain(() => {
      return composition.removeReference(key);
    });

    return yield* save(revised);
  });
};

/**
 * Builds the operation that applies validated prompt, layout and setting changes to a
 * draft and saves it.
 */
const updateDraft = (dependencies: DraftDependencies) => {
  const save = saveDraft(dependencies);

  return Effect.fn('Drafts.update')(function* (id: string, changes: CompositionChanges) {
    const composition = yield* dependencies.access.composition(id);

    const revised = yield* domain(() => {
      return composition.revise(changes);
    });

    return yield* save(revised);
  });
};

/**
 * Builds the reference loading operation from the request's image store.
 */
const loadReferencesFrom = (dependencies: DraftDependencies) => {
  return loadDraftReferences(dependencies.images);
};

/**
 * Wires the draft use cases to their dependencies to form the service implementation; the request's
 * repositories are resolved on every call.
 */
const make = Effect.gen(function* () {
  const services = yield* DRAFT_SERVICES;

  const dependencies = Effect.map(DRAFT_PORTS, (ports): DraftDependencies => {
    return { ...services, ...ports };
  });

  return {
    attachImage: perCall(dependencies, attachDraftImage),
    create: perCall(dependencies, createDraft),
    loadReferences: perCall(dependencies, loadReferencesFrom),
    read: perCall(dependencies, readDraft),
    removeReference: perCall(dependencies, removeDraftReference),
    save: perCall(dependencies, saveDraft),
    status: perCall(dependencies, draftStatus),
    update: perCall(dependencies, updateDraft),
  };
});

/**
 * Application service for creating, reading and editing composition drafts.
 */
export class DraftService extends Context.Service<DraftService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/drafts/lib/draft-service/DraftService') {
  static readonly layer = Layer.effect(DraftService, make);
}
