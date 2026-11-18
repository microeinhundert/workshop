import { Context, Effect, Layer, Result } from 'effect';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { Composition } from '@/features/drafts/model/composition';
import { requireImageRole } from '@/features/drafts/model/guards';
import { ImageUpload } from '@/features/drafts/model/image-upload';
import { Compositions } from '@/features/drafts/model/ports';
import { requireReferenceBudget, requireStoredReference } from '@/features/drafts/model/reference-guards';
import type { ReferenceImages } from '@/features/drafts/model/reference-images';
import { domain } from '@/shared/lib/effects';
import { Images, Credentials, Attachments, Time, Ids, type GenerationImages } from '@/shared/model/ports';
import type { CompositionRecord, ImageRole } from '@/shared/model/types';

const make = Effect.gen(function* () {
  const compositions = yield* Compositions,
    images = yield* Images,
    credentials = yield* Credentials;
  const attachments = yield* Attachments,
    time = yield* Time,
    ids = yield* Ids,
    access = yield* DraftAccess;
  const loadReferences = Effect.fn('Drafts.loadReferences')(function* (references: ReferenceImages) {
    const loaded = yield* Effect.reduce(
      references.entries(),
      (): { images: GenerationImages; size: number } => ({ images: {}, size: 0 }),
      (state, [role, reference]) =>
        Effect.gen(function* () {
          const found = yield* images.get(reference.id);
          const asset = yield* Effect.fromResult(requireStoredReference(found));
          const size = state.size + asset.size;
          yield* Effect.fromResult(requireReferenceBudget(size));
          return { images: { ...state.images, [role]: { ...reference, asset } }, size };
        }),
    );
    return loaded.images;
  });
  const save = Effect.fn('Drafts.save')(function* (composition: Composition) {
    const now = yield* time.timestamp;
    composition.touch(now);
    yield* compositions.save(composition);
    return { ...composition.toJSON(), reference_map: composition.references.mapping() };
  });
  const status = Effect.fn('Drafts.status')(function* (draftId?: string) {
    return {
      connected: yield* credentials.configured(),
      drafts: (yield* compositions.list()).map((value) => value.summary()),
      draft_id: draftId || null,
    };
  });
  const create = Effect.fn('Drafts.create')(function* () {
    return yield* save(Composition.create(yield* ids.next, yield* time.timestamp));
  });
  const read = Effect.fn('Drafts.read')(function* (id: string) {
    const composition = yield* access.composition(id);
    return {
      ...composition.toJSON(),
      reference_map: composition.references.mapping(),
      images: yield* loadReferences(composition.references),
    };
  });
  const attachImage = Effect.fn('Drafts.attachImage')(function* (
    id: string,
    input: {
      role: ImageRole;
      file?: unknown;
      reference_key?: string;
      purpose?: string;
    },
  ) {
    const composition = yield* access.composition(id);
    const { role, file, reference_key = '', purpose = '' } = input;
    yield* domain(() =>
      Result.gen(function* () {
        yield* requireImageRole(role);
        if (role === 'reference') yield* composition.validateReferenceAttachment(reference_key, purpose);
      }),
    );
    const bytes = yield* attachments.download(file);
    const image = yield* domain(() => ImageUpload.make({ role, ...bytes }));
    const retained = composition.references.entries().filter(([slot, reference]) => slot !== role && !(role === 'reference' && reference.key === reference_key));
    const total = yield* Effect.reduce(
      retained,
      () => image.data.length,
      (size, [, reference]) =>
        Effect.gen(function* () {
          const found = yield* images.get(reference.id);
          const asset = yield* Effect.fromResult(requireStoredReference(found));
          return size + asset.size;
        }),
    );
    yield* Effect.fromResult(requireReferenceBudget(total));
    const imageId = yield* ids.next;
    yield* images.put(imageId, image);
    yield* domain(() => (role === 'reference' ? composition.attachReference(reference_key, purpose, image.reference(imageId)) : composition.attach(role, image.reference(imageId))));
    return yield* save(composition);
  });
  const removeReference = Effect.fn('Drafts.removeReference')(function* (id: string, key: string) {
    const composition = yield* access.composition(id);
    yield* domain(() => composition.removeReference(key));
    return yield* save(composition);
  });
  const update = Effect.fn('Drafts.update')(function* (id: string, changes: Partial<CompositionRecord>) {
    const composition = yield* access.composition(id);
    yield* domain(() => composition.revise(changes));
    return yield* save(composition);
  });
  return {
    status,
    create,
    read,
    attachImage,
    removeReference,
    update,
    loadReferences,
    save,
  };
});
export class DraftService extends Context.Service<DraftService, Effect.Success<typeof make>>()('Studio/Drafts') {
  static readonly layer = Layer.effect(DraftService, make);
}
