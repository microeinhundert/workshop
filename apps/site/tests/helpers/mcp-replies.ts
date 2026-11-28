import { Effect, Predicate, Schema } from 'effect';

/**
 * A JSON-RPC error reply of the MCP endpoint.
 */
const McpErrorReplySchema = Schema.Struct({
  code: Schema.Finite,
  message: Schema.String,
});

/**
 * A JSON-RPC reply of the MCP endpoint: a result, whose shape depends on the method, or an error.
 */
export const McpReplySchema = Schema.Struct({
  error: Schema.optionalKey(McpErrorReplySchema),
  result: Schema.optionalKey(Schema.Json),
});

/**
 * A JSON-RPC reply of the MCP endpoint.
 */
type McpReply = typeof McpReplySchema.Type;

/**
 * Decodes the result of a JSON-RPC reply through the schema of its method's result; a reply without a result fails
 * the test loudly.
 */
export const decodeReplyResult = Effect.fn('decodeReplyResult')(function* <Result, Encoded>(reply: McpReply, schema: Schema.Codec<Result, Encoded>) {
  if (Predicate.isUndefined(reply.result)) {
    return yield* Effect.die(`MCP request failed: ${reply.error?.message ?? 'no result'}`);
  }

  return yield* Schema.decodeUnknownEffect(schema)(reply.result);
});
