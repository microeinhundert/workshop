import { Arbitrary, Schema } from 'effect';

/**
 * Any value of a Schema, on the side the code works with.
 */
export const anyOf = <Value>(schema: Schema.Codec<Value, unknown>) => {
  return Arbitrary.schema(Schema.toType(schema));
};

/**
 * One or two values. More make a document larger and no different.
 */
export const fewOf = <Value>(value: Arbitrary.Arbitrary<Value>) => {
  return Arbitrary.array(value, {
    maxLength: 2,
    minLength: 1,
  });
};
