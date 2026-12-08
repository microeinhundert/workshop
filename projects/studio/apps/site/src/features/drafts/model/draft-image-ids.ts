import { Array } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';

/**
 * The ids of the stored images a draft attaches, scene and person included.
 */
export const imageIdsOf = (draft: Composition) => {
  return Array.map(draft.referenceImages.entries(), ([, image]) => {
    return image.id;
  });
};
