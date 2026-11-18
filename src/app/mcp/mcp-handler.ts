import { Effect, Option, Result, Schema } from 'effect';
import type { McpSchema } from 'effect/ai';

import type { AuthenticationError, InboundFailure } from '@/app/http/errors';
import { requireSupportedResourceMethod } from '@/app/http/request-guards';
import { attachmentFailedAnnotations, attachmentStartedAnnotations, encodeToolResult, toolCompletedAnnotations, toolFailure } from '@/app/mcp/mcp-responses';
import { toolList } from '@/app/mcp/tool-contracts';
import { invokeTool } from '@/app/mcp/tool-router';
import type { RequestServices, StudioRequirements } from '@/app/studio-service';
import { textOr } from '@/shared/lib/text';
import type { ValidationError } from '@/shared/model/domain-errors';
import type { CredentialConfigurationError, StudioFailure } from '@/shared/model/errors';

/**
 * The tool whose calls are logged with attachment diagnostics, because native file binding is the most fragile step.
 */
const ATTACH_IMAGE_TOOL = 'compose_attach_image';

/**
 * Protocol version answered when the client does not request one.
 */
const DEFAULT_PROTOCOL_VERSION = '2025-11-25';

/**
 * Protocol version advertised to clients that discover the server before initializing.
 */
const DISCOVERY_PROTOCOL_VERSION = '2026-07-28';

/**
 * Parameters of a JSON-RPC message; absent parameters, tool names and tool arguments decode as empty.
 */
const McpParamsSchema = Schema.Struct({
  arguments: Schema.JsonObject.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  name: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed(''))),
  protocolVersion: Schema.optionalKey(Schema.String),
});

/**
 * The JSON-RPC message fields the MCP endpoint reads; anything else in the envelope is ignored.
 */
export const McpMessageSchema = Schema.Struct({
  id: Schema.optionalKey(Schema.Json),
  method: Schema.String,
  params: McpParamsSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
});

/**
 * A decoded JSON-RPC message.
 */
export type McpMessage = typeof McpMessageSchema.Type;

/**
 * The parameters of a decoded JSON-RPC message.
 */
type McpParams = typeof McpParamsSchema.Type;

/**
 * Runs a Studio program for the authenticated user of the current request.
 */
export type ProvideStudio = <Value, Failure>(
  effect: Effect.Effect<Value, Failure, StudioRequirements>,
) => Effect.Effect<Value, AuthenticationError | CredentialConfigurationError | Failure | ValidationError, RequestServices>;

/**
 * The `resources/list` result: the plugin publishes no resources.
 */
const RESOURCE_LIST = { resources: [] };

/**
 * The `server/discover` result: tool capability and the protocol versions this server speaks.
 */
const DISCOVERY = { capabilities: { tools: {} }, resultType: 'complete', supportedVersions: [DISCOVERY_PROTOCOL_VERSION] };

/**
 * Invokes a tool for the current user and presents its result for the MCP transport.
 */
const invokeAndPresent = Effect.fnUntraced(function* ({ arguments: input, name }: McpParams, origin: string, provide: ProvideStudio) {
  const present = yield* provide(invokeTool(name, input));
  const reply = yield* present(origin);

  return reply.result;
});

/**
 * Logs the failure of an attachment call; other tool failures are already visible in the tool result.
 */
const logToolFailure = Effect.fnUntraced(function* (name: string, failure: InboundFailure | StudioFailure) {
  if (name !== ATTACH_IMAGE_TOOL) {
    return;
  }

  yield* Effect.logWarning('compose_attachment_failed').pipe(Effect.annotateLogs(attachmentFailedAnnotations(failure)));
});

/**
 * Logs the start of an attachment call with the shape of its file input, never its contents.
 */
const logAttachmentStart = (input: McpParams['arguments']) => {
  return Effect.logInfo('compose_attachment_started').pipe(Effect.annotateLogs(attachmentStartedAnnotations(input.file)));
};

/**
 * Logs a completed tool call with the sizes of its response and result.
 */
const logToolCompletion = Effect.fnUntraced(function* (result: McpSchema.CallToolResult, response: Effect.Success<ReturnType<typeof encodeToolResult>>) {
  const completed = yield* toolCompletedAnnotations(result, response);
  yield* Effect.logInfo('compose_tool_completed').pipe(Effect.annotateLogs(completed));
});

/**
 * Runs a `tools/call` request; tool failures become an MCP error result instead of a JSON-RPC error.
 */
const callTool = Effect.fnUntraced(function* (params: McpParams, origin: string, provide: ProvideStudio) {
  const { arguments: input, name } = params;

  if (name === ATTACH_IMAGE_TOOL) {
    yield* logAttachmentStart(input);
  }

  const outcome = yield* Effect.result(invokeAndPresent(params, origin, provide));

  if (Result.isFailure(outcome)) {
    yield* logToolFailure(name, outcome.failure);

    return yield* encodeToolResult(toolFailure(name, outcome.failure));
  }

  const response = yield* encodeToolResult(outcome.success);
  yield* logToolCompletion(outcome.success, response);

  return response;
});

/**
 * The `initialize` result: server identity, tool capability and negotiated protocol version.
 * The client's requested protocol version is answered, or the default when it sent none.
 */
const describeServer = (params: McpParams) => {
  return {
    capabilities: { tools: {} },
    protocolVersion: textOr(params.protocolVersion, DEFAULT_PROTOCOL_VERSION),
    serverInfo: { name: 'flux-person-compose-studio', version: '1.0.0' },
  };
};

/**
 * The JSON-RPC `result` of every supported method.
 */
type McpResult = Effect.Success<ReturnType<typeof callTool>> | ReturnType<typeof describeServer> | typeof DISCOVERY | typeof RESOURCE_LIST | { readonly tools: ReturnType<typeof toolList> };

/**
 * Answers the discovery and listing methods, which need neither a user nor Studio data.
 */
const describeCapabilities = (method: string, params: McpParams): Option.Option<McpResult> => {
  switch (method) {
    case 'initialize': {
      return Option.some(describeServer(params));
    }

    case 'resources/list': {
      return Option.some(RESOURCE_LIST);
    }

    case 'server/discover': {
      return Option.some(DISCOVERY);
    }

    case 'tools/list': {
      return Option.some({ tools: toolList() });
    }

    default: {
      return Option.none();
    }
  }
};

/**
 * Answers one JSON-RPC request; `Option.none()` means the method is not supported.
 */
export const handleMcp = Effect.fnUntraced(function* (message: McpMessage, origin: string, provide: ProvideStudio) {
  const { method, params } = message;
  const capabilities = describeCapabilities(method, params);

  if (Option.isSome(capabilities)) {
    return capabilities;
  }

  yield* Effect.fromResult(requireSupportedResourceMethod(method));

  if (method !== 'tools/call') {
    return Option.none<McpResult>();
  }

  const result: McpResult = yield* callTool(params, origin, provide).pipe(Effect.annotateLogs({ tool: params.name }));

  return Option.some(result);
});
