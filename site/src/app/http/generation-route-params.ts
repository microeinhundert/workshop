import { Effect } from 'effect';

import { requireGenerationRef } from '@/shared/model/identity';

/**
 * The draft and request ids of a generation route.
 */
export interface RefParams {
  readonly draftId: string;
  readonly requestId: string;
}

/**
 * Validates the draft and request ids of a page route.
 */
export const refFrom = (params: RefParams) => {
  return Effect.fromResult(requireGenerationRef(params.draftId, params.requestId));
};
