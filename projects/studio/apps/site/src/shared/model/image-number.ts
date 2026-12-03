import { Schema, SchemaTransformation } from 'effect';

/**
 * The one-based number a reference image has within its generation.
 */
export const ImageNumberSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

/**
 * Decimal digits without a leading zero, as a URL names an image number.
 */
const ImageNumberDigitsSchema = /* @__PURE__ */ Schema.String.check(/* @__PURE__ */ Schema.isPattern(/^[1-9][0-9]*$/u));

/**
 * An image number as a URL names it: decimal digits without a leading zero, decoded into the number of a reference.
 */
export const ImageNumberFromDigitsSchema = /* @__PURE__ */ ImageNumberDigitsSchema.pipe(Schema.decodeTo(ImageNumberSchema, SchemaTransformation.numberFromString));
