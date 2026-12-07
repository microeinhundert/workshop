import { Array, DateTime, Effect, Ref } from 'effect';

import { releaseUploads, type UploadServices } from '#src/features/drafts/lib/draft-uploads.ts';
import type { Compositions, DraftChange } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { imageIdsOf } from '#src/features/drafts/model/draft-image-ids.ts';
import { draftView } from '#src/features/drafts/model/draft-views.ts';
import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';

/**
 * The collaborators persisting a draft needs: the signed-in user's composition repository and what removes the uploads
 * a change drops.
 */
interface SaveServices extends UploadServices {
  readonly compositions: Compositions['Service'];
}

/**
 * Builds the operation that stamps a new draft with the current time, stores it and returns it with its reference map.
 */
export const addDraft = (services: Pick<SaveServices, 'compositions'>) => {
  return Effect.fn('Drafts.add')(function* (composition: Composition) {
    const now = yield* DateTime.now;
    const touched = composition.touch(now);
    yield* services.compositions.add(touched);

    return draftView(touched);
  });
};

/**
 * Builds the operation that changes a stored draft, stamps it with the current time and returns it with its reference
 * map. The change sees the draft as it is stored when it is written. The uploads the written change dropped (a replaced
 * or removed reference) are removed once nothing names them (`releaseUploads`).
 */
export const changeDraft = (services: SaveServices) => {
  const release = releaseUploads(services);

  return Effect.fn('Drafts.change')(function* <Failure, Requirements>(draftId: DraftId, change: DraftChange<Failure, Requirements>) {
    const dropped = yield* Ref.make<readonly ImageId[]>([]);

    const changed = yield* services.compositions.change(
      draftId,
      Effect.fnUntraced(function* (draft) {
        const next = yield* change(draft);
        const now = yield* DateTime.now;
        const touched = next.touch(now);
        // A change applied again after a concurrent write replaces the answer of the attempt that lost.
        yield* Ref.set(dropped, Array.difference(imageIdsOf(draft), imageIdsOf(touched)));

        return touched;
      }),
    );

    const droppedIds = yield* Ref.get(dropped);
    yield* release(draftId, droppedIds);

    return draftView(changed);
  });
};
