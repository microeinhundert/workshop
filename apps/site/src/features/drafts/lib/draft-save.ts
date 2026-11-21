import { DateTime, Effect } from 'effect';

import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { draftView } from '#src/features/drafts/model/draft-views.ts';

/**
 * The collaborators saving a draft needs: the signed-in user's composition repository.
 */
interface SaveServices {
  readonly compositions: Compositions['Service'];
}

/**
 * Builds the operation that stamps a draft with the current time, persists it and returns
 * it with its reference map.
 */
export const saveDraft = (services: SaveServices) => {
  return Effect.fn('Drafts.save')(function* (composition: Composition) {
    const now = yield* DateTime.now;
    const touched = composition.touch(now);
    yield* services.compositions.save(touched);

    return draftView(touched);
  });
};
