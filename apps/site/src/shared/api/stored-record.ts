import { type Effect, Schema } from 'effect';

/**
 * The JSON codec of one kind of stored record: it decodes a parsed JSON body and encodes a value as JSON text.
 */
export interface StoredRecord<Value> {
  readonly decode: (body: Schema.Json) => Effect.Effect<Value, Schema.SchemaError>;
  readonly encode: (value: Value) => Effect.Effect<string, Schema.SchemaError>;
}

/**
 * Builds the JSON codec of one kind of stored record: it decodes the parsed JSON body of an object and encodes a value as
 * the JSON text to store. An adapter builds it once per schema at module scope, so no request rebuilds a codec.
 */
export const storedRecord = <Value>(schema: Schema.Codec<Value, unknown>): StoredRecord<Value> => {
  return {
    decode: Schema.decodeEffect(schema),
    encode: Schema.encodeEffect(Schema.fromJsonString(schema)),
  };
};
