import { Effect, flow, Result, Schema, SchemaTransformation, Struct } from 'effect';

import { ReferenceAddressSchema } from '#src/features/results/model/result-references.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * An image number as a route names it: decimal digits without a leading zero, decoded into the number of a reference.
 */
const ImageNumberFromDigits = Schema.String.check(Schema.isPattern(/^[1-9][0-9]*$/u)).pipe(Schema.decodeTo(ReferenceAddressSchema.fields.imageNumber, SchemaTransformation.numberFromString));

/**
 * The draft id, request id and image number of a reference image route, as the route names them.
 */
const ReferenceParamsSchema = ReferenceAddressSchema.mapFields(
  Struct.assign({
    imageNumber: ImageNumberFromDigits,
  }),
);

/**
 * The draft id, request id and image number of a reference image route, as the route names them.
 */
export type ReferenceParams = typeof ReferenceParamsSchema.Encoded;

/**
 * The failure for route parameters that address no reference image.
 */
const invalidReference = () => {
  return ValidationError.make({
    message: 'Invalid reference image address',
  });
};

/**
 * Decodes the parameters of a reference image route into the reference they address.
 */
export const referenceFrom = flow(Schema.decodeResult(ReferenceParamsSchema), Result.mapError(invalidReference), Effect.fromResult);
