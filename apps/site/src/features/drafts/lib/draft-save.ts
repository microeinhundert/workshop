import { DateTime, Effect } from 'effect';

import type { Compositions, DraftChange } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { draftView } from '#src/features/drafts/model/draft-views.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';

/**
 * The collaborators persisting a draft needs: the signed-in user's composition repository.
 */
interface SaveServices {
  readonly compositions: Compositions['Service'];
}

/**
 * Builds the operation that stamps a new draft with the current time, stores it and returns it with its reference map.
 */
export const addDraft = (services: SaveServices) => {
  return Effect.fn('Drafts.add')(function* (composition: Composition) {
    const now = yield* DateTime.now;
    const touched = composition.touch(now);
    yield* services.compositions.add(touched);

    return draftView(touched);
  });
};

/**
 * Builds the operation that changes a stored draft, stamps it with the current time and returns it with its reference
 * map. The change sees the draft as it is stored when it is written.
 */
export const changeDraft = (services: SaveServices) => {
  return Effect.fn('Drafts.change')(function* <Failure, Requirements>(draftId: DraftId, change: DraftChange<Failure, Requirements>) {
    const changed = yield* services.compositions.change(
      draftId,
      Effect.fnUntraced(function* (draft) {
        const next = yield* change(draft);
        const now = yield* DateTime.now;

        return next.touch(now);
      }),
    );

    return draftView(changed);
  });
};
