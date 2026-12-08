import { Array, Context, DateTime, Effect, Layer, Struct } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { attachDraftImage, attachDraftScene } from '#src/features/drafts/lib/draft-attachment.ts';
import { loadDraftReferences, previewDraftReferences } from '#src/features/drafts/lib/draft-references.ts';
import { addDraft, changeDraft } from '#src/features/drafts/lib/draft-save.ts';
import { draftThumbnails } from '#src/features/drafts/lib/draft-thumbnails.ts';
import { loadSubmissionReferences } from '#src/features/drafts/lib/submission-references.ts';
import { Attachments } from '#src/features/drafts/model/chat-images.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { type DraftAddressSchema, type DraftRevisionSchema, draftView, type ReferenceRemovalSchema, type ReferenceRequestSchema } from '#src/features/drafts/model/draft-views.ts';
import { ImageNames } from '#src/features/drafts/model/image-names.ts';
import { ImageNormalizer } from '#src/features/drafts/model/image-normalizer.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import type { StudioFocus } from '#src/features/drafts/model/studio-overview.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { perCall } from '#src/shared/lib/per-call.ts';
import { DraftIdSchema, newId } from '#src/shared/model/identifiers.ts';

/**
 * Resolves the services the draft use cases share once, when the service layer is built.
 */
const DRAFT_SERVICES = Effect.gen(function* () {
  return {
    access: yield* DraftAccess,
    attachments: yield* Attachments,
    normalizer: yield* ImageNormalizer,
    previews: yield* ReferencePreviews,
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
    names: yield* ImageNames,
  };
});

/**
 * The services and request ports every draft operation receives as one plain dependencies object.
 */
type DraftDependencies = Effect.Success<typeof DRAFT_PORTS> & Effect.Success<typeof DRAFT_SERVICES>;

/**
 * Builds the operation that reports whether a BFL key is connected together with the user's recent drafts and the
 * draft the caller asked about, if any.
 */
const draftStatus = (dependencies: DraftDependencies) => {
  return Effect.fn('Drafts.status')(function* (focus: StudioFocus = {}) {
    const connected = yield* dependencies.credentials.configured;
    const drafts = yield* dependencies.compositions.list;

    return {
      ...focus,
      connected,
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
  const add = addDraft(dependencies);

  return Effect.fn('Drafts.create')(function* () {
    const id = yield* newId(DraftIdSchema, dependencies.random);
    const now = yield* DateTime.now;

    return yield* add(Composition.create(id, now));
  });
};

/**
 * Reads one owned draft's saved state without loading any image asset or submitting work.
 */
const readDraftState = (dependencies: DraftDependencies) => {
  return Effect.fn('Drafts.state')(function* (address: typeof DraftAddressSchema.Type) {
    const composition = yield* dependencies.access.composition(address.draftId);

    return draftView(composition);
  });
};

/**
 * Builds the operation that checks a named reference may be uploaded to an owned draft (its key, its purpose and room
 * for one more reference) and answers the draft as it is, so its card can ask for the photo. It stores nothing.
 */
const requestDraftReference = (dependencies: DraftDependencies) => {
  return Effect.fn('Drafts.requestReference')(function* (request: typeof ReferenceRequestSchema.Type) {
    const composition = yield* dependencies.access.composition(request.draftId);
    yield* domain(() => {
      return composition.requireValidAttachment('reference', request.referenceKey, request.purpose);
    });

    return draftView(composition);
  });
};

/**
 * Builds the operation that reads the addressed draft together with a bounded preview of each reference image.
 */
const readDraft = (dependencies: DraftDependencies) => {
  const loadReferences = loadDraftReferences(dependencies);
  const previewReferences = previewDraftReferences(dependencies);

  return Effect.fn('Drafts.read')(function* (address: typeof DraftAddressSchema.Type) {
    const composition = yield* dependencies.access.composition(address.draftId);
    const loadedImages = yield* loadReferences(composition.referenceImages);

    return {
      ...draftView(composition),
      images: yield* previewReferences(loadedImages),
    };
  });
};

/**
 * Builds the operation that removes the requested optional reference from its draft and saves it.
 */
const removeDraftReference = (dependencies: DraftDependencies) => {
  const change = changeDraft(dependencies);

  return Effect.fn('Drafts.removeReference')(function* (removal: typeof ReferenceRemovalSchema.Type) {
    return yield* change(removal.draftId, (composition) => {
      return domain(() => {
        return composition.requireRemovedReference(removal.referenceKey);
      });
    });
  });
};

/**
 * Builds the operation that applies a revision's validated prompt, layout and setting changes to its draft and saves
 * it.
 */
const updateDraft = (dependencies: DraftDependencies) => {
  const change = changeDraft(dependencies);

  return Effect.fn('Drafts.update')(function* (revision: typeof DraftRevisionSchema.Type) {
    return yield* change(revision.draftId, (composition) => {
      return domain(() => {
        return composition.requireRevision(revision);
      });
    });
  });
};

/**
 * Wires the draft use cases to their dependencies to form the service implementation; the request's
 * repositories are resolved on every call.
 */
const make = Effect.gen(function* () {
  const services = yield* DRAFT_SERVICES;

  const dependencies = Effect.map(DRAFT_PORTS, (ports): DraftDependencies => {
    return Struct.assign(services, ports);
  });

  return {
    add: perCall(dependencies, addDraft),
    attachImage: perCall(dependencies, attachDraftImage),
    attachScene: perCall(dependencies, attachDraftScene),
    create: perCall(dependencies, createDraft),
    loadReferences: perCall(dependencies, loadDraftReferences),
    loadSubmissionReferences: perCall(dependencies, loadSubmissionReferences),
    read: perCall(dependencies, readDraft),
    removeReference: perCall(dependencies, removeDraftReference),
    requestReference: perCall(dependencies, requestDraftReference),
    state: perCall(dependencies, readDraftState),
    status: perCall(dependencies, draftStatus),
    thumbnails: perCall(dependencies, draftThumbnails),
    update: perCall(dependencies, updateDraft),
  };
});

/**
 * Application service for creating, reading and editing composition drafts.
 */
export class DraftService extends Context.Service<DraftService>()('@microeinhundert/studio-site/features/drafts/lib/draft-service/DraftService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
