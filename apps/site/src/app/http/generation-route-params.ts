import { Result, Schema } from 'effect';

import type { RouteParams } from '#src/app/http/user-action.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { GenerationRefSchema, invalidIdentifier } from '#src/shared/model/identifiers.ts';

/**
 * Decodes the captured route parameters as a generation reference.
 */
const decodeRef = Schema.decodeUnknownResult(GenerationRefSchema);

/**
 * Decodes the draft and request ids a generation route captured into the generation reference they name; a missing or
 * malformed id is a validation failure.
 */
export const refFrom = (params: RouteParams) => {
  return domain(() => {
    return Result.mapError(decodeRef(params), invalidIdentifier);
  });
};
