import { Struct } from 'effect';

import { Composition } from '@/features/drafts/model/composition';

/**
 * The stored fields of a draft as plain data together with its reference map, the view every draft operation
 * returns.
 */
export const draftView = (composition: Composition) => {
  return { ...Struct.pick(composition, Struct.keys(Composition.fields)), reference_map: composition.referenceImages.mapping() };
};
