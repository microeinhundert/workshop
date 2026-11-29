import { Effect, flow, Result, Schema } from 'effect';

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
 * Decodes the parameters of a reference image route into the reference they address, with the schema of the route's own
 * parameters.
 */
export const referenceFrom = flow(Schema.decodeUnknownResult(Schema.Struct(FileRoute.routes.ReferenceImage.params)), Result.mapError(invalidReference), Effect.fromResult);
