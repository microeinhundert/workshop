import { Console, Effect } from 'effect';

import { encodeProtocolSchemas, type ProtocolContracts, protocolSchemas } from '#src/shared/model/protocol-schema.ts';

/**
 * Prints the JSON Schemas of the executable protocol for the given contracts on standard output, as one JSON object.
 */
export const printProtocolSchemas = Effect.fn('printProtocolSchemas')(function* (contracts: ProtocolContracts) {
  const text = yield* encodeProtocolSchemas(protocolSchemas(contracts));

  yield* Console.log(text);
});
