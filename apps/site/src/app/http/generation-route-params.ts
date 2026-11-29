import { Effect, flow, Result, Schema } from 'effect';

import { GenerationRefSchema, invalidIdentifier } from '#src/shared/model/identifiers.ts';

/**
 * Decodes the draft and request ids a generation route captured into the generation reference they name; a missing or
 * malformed id is a validation failure.
 */
export const refFrom = flow(Schema.decodeUnknownResult(GenerationRefSchema), Result.mapError(invalidIdentifier), Effect.fromResult);
