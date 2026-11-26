import { Effect, Schema } from 'effect';

/**
 * The tool call a recorded case asks for: the tool, its arguments as JSON text and the protocol version spoken.
 */
export interface ToolCall {
  readonly argumentsJson: string;
  readonly name: string;
  readonly protocolVersion: string;
}

/**
 * The body of a Model Context Protocol `tools/call` request, as JSON text.
 */
const ToolCallBodySchema = Schema.fromJsonString(
  Schema.Struct({
    id: Schema.Literal(1),
    jsonrpc: Schema.Literal('2.0'),
    method: Schema.Literal('tools/call'),
    params: Schema.Struct({
      _meta: Schema.Record(Schema.String, Schema.Json),
      arguments: Schema.Json,
      name: Schema.String,
    }),
  }),
);

/**
 * Writes a request body.
 */
const encodeBody = Schema.encodeEffect(ToolCallBodySchema);

/**
 * Reads the arguments a case gives as JSON text.
 */
const decodeArguments = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The request body of one tool call; fails when its arguments are not JSON.
 */
export const toolCallRequest = Effect.fn('toolCallRequest')(function* ({ argumentsJson, name, protocolVersion }: ToolCall) {
  const parsed = yield* decodeArguments(argumentsJson);

  return yield* encodeBody({
    id: 1,
    jsonrpc: '2.0',
    method: 'tools/call',
    params: {
      _meta: {
        'io.modelcontextprotocol/clientCapabilities': {},
        'io.modelcontextprotocol/protocolVersion': protocolVersion,
      },
      arguments: parsed,
      name,
    },
  });
});
