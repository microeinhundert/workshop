import { DateTime, Effect } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import type { Compositions } from '@/features/drafts/model/composition-repository';
import { draftView } from '@/features/drafts/model/draft-views';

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
