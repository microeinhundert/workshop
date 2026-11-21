import { Effect, flow } from 'effect';

import { type GenerationRefSchema, requireGenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * The draft and request ids of a generation route, as the route names them.
 */
export type RefParams = typeof GenerationRefSchema.Encoded;

/**
 * Decodes the draft and request ids of a page route into the generation reference they name.
 */
export const refFrom = flow(requireGenerationRef, Effect.fromResult);
