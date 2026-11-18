import { Schema } from 'effect';

/**
 * Codec between a serializable value and its JSON text.
 * Encoding goes through `JSON.stringify`, so `toJSON` methods and omitted `undefined` fields behave as on the wire.
 */
const JSON_TEXT = Schema.fromJsonString(Schema.Unknown);

/**
 * Serializes Studio-owned plain data, such as response bodies, stored records and log events, to JSON text.
 * Studio only serializes acyclic data without BigInts, which the codec always encodes.
 */
export const encodeJson = Schema.encodeUnknownSync(JSON_TEXT);
