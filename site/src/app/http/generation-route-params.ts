import { Effect } from 'effect';

import { type GenerationRefSchema, requireGenerationRef } from '@/shared/model/identity';

/**
 * The draft and request ids of a generation route.
 */
export type RefParams = typeof GenerationRefSchema.Encoded;

/**
 * Validates the draft and request ids of a page route.
 */
export const refFrom = (params: RefParams) => {
  return Effect.fromResult(requireGenerationRef(params.draftId, params.requestId));
};
