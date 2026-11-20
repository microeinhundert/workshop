import { Schema } from 'effect';

/**
 * The JSON codec of one kind of stored record: it decodes the parsed JSON body of an object and encodes a value as
 * the JSON text to store. An adapter builds it once per schema at module scope, so no request rebuilds a codec.
 */
export const storedRecord = <Value>(schema: Schema.Codec<Value, unknown>) => {
  return { decode: Schema.decodeEffect(schema), encode: Schema.encodeEffect(Schema.fromJsonString(schema)) };
};

/**
 * The JSON codec of one kind of stored record.
 */
export type StoredRecord<Value> = ReturnType<typeof storedRecord<Value>>;
