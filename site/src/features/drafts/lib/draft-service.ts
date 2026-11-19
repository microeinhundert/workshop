import { Array, Context, DateTime, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { attachDraftImage } from '@/features/drafts/lib/draft-attachment';
import { loadDraftReferences } from '@/features/drafts/lib/draft-references';
import { saveDraft } from '@/features/drafts/lib/draft-save';
import { draftView } from '@/features/drafts/lib/draft-view';
import { Composition, type CompositionChanges } from '@/features/drafts/model/composition';
import { Compositions } from '@/features/drafts/model/composition-repository';
import { domain } from '@/shared/lib/domain-effect';
import { perCall } from '@/shared/lib/per-call';
import { textOr } from '@/shared/lib/text';
import { Attachments } from '@/shared/model/chat-images';
import { Credentials } from '@/shared/model/credential-vault';
import { newIdentifier } from '@/shared/model/identity';
import { Images } from '@/shared/model/image-store';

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
  const loadReferences = loadDraftReferences(dependencies);

  return Effect.fn('Drafts.read')(function* (id: string) {
    const composition = yield* dependencies.access.composition(id);
    const loadedImages = yield* loadReferences(composition.referenceImages);

    return { ...draftView(composition), images: loadedImages };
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
    loadReferences: perCall(dependencies, loadDraftReferences),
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
