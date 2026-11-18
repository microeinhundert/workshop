import { Schema } from 'effect';

/**
 * Value a test sends as JSON; like `JSON.stringify`, encoding drops object members that are undefined.
 */
export type WireValue = boolean | null | number | readonly WireValue[] | string | undefined | WireArguments;

/**
 * JSON arguments of a tool call or JSON-RPC message.
 */
export interface WireArguments {
  readonly [key: string]: WireValue;
}

/**
 * Encodes a test value as JSON text, dropping undefined members as `JSON.stringify` does.
 */
export const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Parses a captured JSON request body, which must be text.
 */
export const decodeJson = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json));
