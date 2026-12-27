import { Schema } from 'effect';
import { Flag, Primitive } from 'effect/cli';

import { readFlag, textReader } from '#src/app/cli/schema-flag.ts';

/**
 * Reads a JSON object as the schema's value, refusing a field the value does not take.
 */
export const jsonReader = <Value>(schema: Schema.Codec<Value, unknown>) => {
  return textReader(Primitive.String, Schema.fromJsonString(schema), {
    onExcessProperty: 'error',
  });
};

/**
 * The flag of the given name that takes a value with fields of its own as a JSON object, such as a layer of a picture.
 */
export const jsonFlag = <Value>(name: string, schema: Schema.Codec<Value, unknown>) => {
  return readFlag(name, jsonReader(schema)).pipe(Flag.withMetavar('json'));
};
