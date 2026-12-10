// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Console, Effect } from 'effect';

import { encodeIndentedJson, type ProtocolContracts, protocolSchemas } from '#src/shared/model/protocol-schema.ts';

/**
 * Prints the JSON Schemas of the executable protocol for the given contracts on standard output, as one JSON object.
 */
export const printProtocolSchemas = Effect.fn('printProtocolSchemas')(function* (contracts: ProtocolContracts) {
  const text = yield* encodeIndentedJson(protocolSchemas(contracts));

  yield* Console.log(text);
});
