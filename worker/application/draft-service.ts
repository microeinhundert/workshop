import { Context, Effect, HashSet, Layer, Result } from 'effect';
import {
  Compositions,
  Images,
  Credentials,
  Attachments,
  Time,
  Ids,
  type GenerationImages,
} from './ports.ts';
import { RecordAccess } from './record-access.ts';
import { domain } from './effects.ts';
import { GenerationRef } from '../domain/identity.ts';
import { Composition } from '../domain/composition.ts';
import { ImageUpload } from '../domain/image.ts';
import type { ReferenceImages } from '../domain/reference-images.ts';
import type { Generation } from '../domain/generation.ts';
import type { CompositionRecord, ImageRole, ReferenceSet } from '../domain/types.ts';
import {
  requireReferenceBudget,
  requireStoredReference,
} from '../domain/reference-guards.ts';
import { requireImageRole } from '../domain/guards.ts';
import { requireUnvisitedRevision } from './guards.ts';
import type { Operation } from './ports.ts';

const make = Effect.gen(function* () {
  const compositions = yield* Compositions,
    images = yield* Images,
    credentials = yield* Credentials;
  const attachments = yield* Attachments,
    time = yield* Time,
    ids = yield* Ids,
    access = yield* RecordAccess;
  const loadReferences = Effect.fn('Drafts.loadReferences')(function* (
    references: ReferenceImages,
  ) {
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
        if (role === 'reference')
          yield* composition.validateReferenceAttachment(reference_key, purpose);
      }),
    );
    const bytes = yield* attachments.download(file);
    const image = yield* domain(() => ImageUpload.make({ role, ...bytes }));
    const retained = composition.references
      .entries()
      .filter(
        ([slot, reference]) =>
          slot !== role && !(role === 'reference' && reference.key === reference_key),
      );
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
    yield* domain(() =>
      role === 'reference'
        ? composition.attachReference(reference_key, purpose, image.reference(imageId))
        : composition.attach(role, image.reference(imageId)),
    );
    return yield* save(composition);
  });
  const removeReference = Effect.fn('Drafts.removeReference')(function* (
    id: string,
    key: string,
  ) {
    const composition = yield* access.composition(id);
    yield* domain(() => composition.removeReference(key));
    return yield* save(composition);
  });
  const update = Effect.fn('Drafts.update')(function* (
    id: string,
    changes: Partial<CompositionRecord>,
  ) {
    const composition = yield* access.composition(id);
    yield* domain(() => composition.revise(changes));
    return yield* save(composition);
  });
  const originalReferences = (initial: Generation): Operation<ReferenceSet> =>
    Effect.gen(function* () {
      let generation = initial;
      const { person, references = [] } = generation.inputSnapshot;
      let visited = HashSet.empty<string>();
      while (true) {
        const input = generation.inputSnapshot;
        if (!input.parent || input.reference_mode === 'original')
          return { scene: input.scene, person, references };
        const ref = yield* domain(() =>
          GenerationRef.make(input.parent!.draft_id, input.parent!.request_id),
        );
        visited = yield* Effect.fromResult(requireUnvisitedRevision(ref, visited));
        generation = yield* access.generation(
          ref,
          'Original reference history is unavailable; start from the original uploaded photos',
        );
      }
    });
  const edit = Effect.fn('Drafts.edit')(function* (
    ref: GenerationRef,
    instruction: string,
  ) {
    const composition = yield* access.composition(ref.draftId);
    const generation = yield* access.generation(
      ref,
      'Select a completed generation from this draft',
    );
    yield* domain(() =>
      generation.requireReady('Select a completed generation from this draft'),
    );
    const references = yield* originalReferences(generation);
    const id = yield* ids.next,
      now = yield* time.timestamp;
    const child = yield* domain(() =>
      composition.branch({
        id,
        now,
        source: generation.inputSnapshot,
        references,
        generation,
        instruction,
      }),
    );
    return yield* save(child);
  });
  return {
    status,
    create,
    read,
    attachImage,
    removeReference,
    update,
    edit,
    loadReferences,
    save,
  };
});
export class DraftService extends Context.Service<
  DraftService,
  Effect.Success<typeof make>
>()('Studio/Drafts') {
  static readonly layer = Layer.effect(DraftService, make);
}
