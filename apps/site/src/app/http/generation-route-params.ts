import { type GenerationRefSchema, requireGenerationRef } from '@studio/shared/model/identifiers.ts';
import { Effect, flow } from 'effect';

/**
 * The draft and request ids of a generation route, as the route names them.
 */
export type RefParams = typeof GenerationRefSchema.Encoded;

/**
 * Decodes the draft and request ids of a page route into the generation reference they name.
 */
export const refFrom = flow(requireGenerationRef, Effect.fromResult);
