import { Schema, SchemaTransformation } from 'effect';

/**
 * The one-based number a reference image has within its generation.
 */
export const ImageNumberSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

/**
 * An image number as a URL names it: decimal digits without a leading zero, decoded into the number of a reference.
 */
export const ImageNumberFromDigitsSchema = Schema.String.check(Schema.isPattern(/^[1-9][0-9]*$/u)).pipe(Schema.decodeTo(ImageNumberSchema, SchemaTransformation.numberFromString));
