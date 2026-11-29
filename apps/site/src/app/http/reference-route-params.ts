import { Result, Schema } from 'effect';

import type { RouteParams } from '#src/app/http/user-action.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure for route parameters that address no reference image.
 */
const invalidReference = () => {
  return ValidationError.make({
    message: 'Invalid reference image address',
  });
};

/**
 * Decodes the captured route parameters with the schema of the reference image route's own parameters.
 */
const decodeReference = Schema.decodeUnknownResult(Schema.Struct(FileRoute.routes.ReferenceImage.params));

/**
 * Decodes the parameters of a reference image route into the reference they address, with the schema of the route's own
 * parameters.
 */
export const referenceFrom = (params: RouteParams) => {
  return domain(() => {
    return Result.mapError(decodeReference(params), invalidReference);
  });
};
