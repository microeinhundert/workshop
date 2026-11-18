import { Context, Effect, Layer, Record, Result } from 'effect';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { Composition } from '@/features/drafts/model/composition';
import { requireImageRole } from '@/features/drafts/model/guards';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { Compositions } from '@/features/drafts/model/ports';
import { requireReferenceBudget, requireStoredReference } from '@/features/drafts/model/reference-guards';
import type { ReferenceImages } from '@/features/drafts/model/reference-images';
import { domain } from '@/shared/lib/effects';
import { Attachments, Credentials, Ids, Images, Time } from '@/shared/model/ports';
import type { CompositionRecord, ImageReference, ImageRole } from '@/shared/model/types';

interface AttachImageInput {
  file?: unknown;
  purpose?: string;
  reference_key?: string;
  role: ImageRole;
}

const requestedDraftId = (draftId: string | undefined) => {
  if (draftId === undefined || draftId === '') {
    return null;
  }
  return draftId;
};

const requireAttachableImage = (composition: Composition, role: ImageRole, referenceKey: string, purpose: string) => {
  return Result.gen(function* () {
    yield* requireImageRole(role);
    if (role === 'reference') {
      yield* composition.validateReferenceAttachment(referenceKey, purpose);
    }
  });
};

const retainedReferences = (references: ReferenceImages, role: ImageRole, referenceKey: string) => {
  return references.entries().filter(([slot, reference]) => {
    const isReplaced = slot === role || (role === 'reference' && reference.key === referenceKey);
    return !isReplaced;
  });
};

const placeImage = (composition: Composition, role: ImageRole, referenceKey: string, purpose: string, image: ImageReference) => {
  if (role === 'reference') {
    return composition.attachReference(referenceKey, purpose, image);
  }
  return composition.attach(role, image);
};

const make = Effect.gen(function* () {
  const access = yield* DraftAccess;
  const attachments = yield* Attachments;
  const compositions = yield* Compositions;
  const credentials = yield* Credentials;
  const ids = yield* Ids;
  const images = yield* Images;
  const time = yield* Time;

  const loadStoredAsset = (reference: ImageReference) => {
    return Effect.gen(function* () {
      const found = yield* images.get(reference.id);
      return yield* Effect.fromResult(requireStoredReference(found));
    });
  };

  const storedSize = (entries: readonly [string, ImageReference][], initialSize: number) => {
    return Effect.gen(function* () {
      let totalSize = initialSize;
      for (const [, reference] of entries) {
        const asset = yield* loadStoredAsset(reference);
        totalSize += asset.size;
      }
      return totalSize;
    });
  };

  const loadReferences = Effect.fn('Drafts.loadReferences')(function* (references: ReferenceImages) {
    let totalSize = 0;
    const loadedEntries = yield* Effect.forEach(references.entries(), ([role, reference]) => {
      return Effect.gen(function* () {
        const asset = yield* loadStoredAsset(reference);
        totalSize += asset.size;
        yield* Effect.fromResult(requireReferenceBudget(totalSize));
        return [role, { ...reference, asset }] as const;
      });
    });
    return Record.fromEntries(loadedEntries);
  });

  const save = Effect.fn('Drafts.save')(function* (composition: Composition) {
    const now = yield* time.timestamp;
    composition.touch(now);
    yield* compositions.save(composition);
    return { ...composition.toJSON(), reference_map: composition.references.mapping() };
  });

  const status = Effect.fn('Drafts.status')(function* (draftId?: string) {
    const connected = yield* credentials.configured();
    const drafts = yield* compositions.list();
    return {
      connected,
      draft_id: requestedDraftId(draftId),
      drafts: drafts.map((draft) => {
        return draft.summary();
      }),
    };
  });

  const create = Effect.fn('Drafts.create')(function* () {
    const id = yield* ids.next;
    const now = yield* time.timestamp;
    return yield* save(Composition.create(id, now));
  });

  const read = Effect.fn('Drafts.read')(function* (id: string) {
    const composition = yield* access.composition(id);
    const referenceMap = composition.references.mapping();
    const loadedImages = yield* loadReferences(composition.references);
    return { ...composition.toJSON(), images: loadedImages, reference_map: referenceMap };
  });

  const attachImage = Effect.fn('Drafts.attachImage')(function* (id: string, input: AttachImageInput) {
    const composition = yield* access.composition(id);
    const { file, purpose = '', reference_key: referenceKey = '', role } = input;
    yield* domain(() => {
      return requireAttachableImage(composition, role, referenceKey, purpose);
    });
    const bytes = yield* attachments.download(file);
    const image = yield* domain(() => {
      return ImageUpload.make({ role, ...bytes });
    });
    const totalSize = yield* storedSize(retainedReferences(composition.references, role, referenceKey), image.data.length);
    yield* Effect.fromResult(requireReferenceBudget(totalSize));
    const imageId = yield* ids.next;
    yield* images.put(imageId, image);
    yield* domain(() => {
      return placeImage(composition, role, referenceKey, purpose, image.reference(imageId));
    });
    return yield* save(composition);
  });

  const removeReference = Effect.fn('Drafts.removeReference')(function* (id: string, key: string) {
    const composition = yield* access.composition(id);
    yield* domain(() => {
      return composition.removeReference(key);
    });
    return yield* save(composition);
  });

  const update = Effect.fn('Drafts.update')(function* (id: string, changes: Partial<CompositionRecord>) {
    const composition = yield* access.composition(id);
    yield* domain(() => {
      return composition.revise(changes);
    });
    return yield* save(composition);
  });

  return { attachImage, create, loadReferences, read, removeReference, save, status, update };
});

export class DraftService extends Context.Service<DraftService, Effect.Success<typeof make>>()('Studio/Drafts') {
  static readonly layer = Layer.effect(DraftService, make);
}
