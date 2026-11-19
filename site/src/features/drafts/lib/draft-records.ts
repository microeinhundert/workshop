import { DateTime, Effect, Struct } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import type { Compositions } from '@/features/drafts/model/composition-repository';

/**
 * The collaborators saving a draft needs: the signed-in user's composition repository.
 */
interface SaveServices {
  readonly compositions: Compositions['Service'];
}

/**
 * The stored fields of a draft as plain data together with its reference map, the view every draft operation
 * returns.
 */
export const draftView = (composition: Composition) => {
  return { ...Struct.pick(composition, Struct.keys(Composition.fields)), reference_map: composition.referenceImages.mapping() };
};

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
