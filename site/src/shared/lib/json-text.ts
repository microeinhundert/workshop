import { Effect, flow, Schema } from 'effect';

/**
 * Codec between a serializable value and its JSON text.
 * Encoding goes through `JSON.stringify`, so `toJSON` methods and omitted `undefined` fields behave as on the wire.
 */
const JSON_TEXT = Schema.fromJsonString(Schema.Unknown);

/**
 * Serializes Studio-owned plain data, such as stored records and log events, to JSON text.
 * Studio only serializes acyclic data without BigInts, so an encoding failure is a programmer error and dies.
 */
export const encodeJson = flow(Schema.encodeUnknownEffect(JSON_TEXT), Effect.orDie);
