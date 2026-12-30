import { Schema } from 'effect';

/**
 * A channel as its flag gives it, none where the flag is not given.
 */
export const given = <Value, Encoded>(schema: Schema.Codec<Value, Encoded>) => {
  return Schema.OptionFromOptionalKey(Schema.toType(schema));
};
