import { Console, Effect } from 'effect';

import { encodeProtocolSchemas, type OperationMessages, protocolSchemas } from '#src/shared/model/protocol-schema.ts';

/**
 * Prints the JSON Schemas of the executable protocol for the given operations on standard output, as one JSON object.
 */
export const printProtocolSchemas = Effect.fn('printProtocolSchemas')(function* (operations: readonly OperationMessages[]) {
  const text = yield* encodeProtocolSchemas(protocolSchemas(operations));

  yield* Console.log(text);
});
