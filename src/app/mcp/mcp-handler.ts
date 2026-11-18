import { Console, Effect, Option, Result } from 'effect';

import type { AuthenticationError, InboundFailure } from '@/app/http/errors';
import { requireSupportedResourceMethod } from '@/app/http/request-guards';
import { attachmentFailedEvent, attachmentStarted, toolCompletedEvent, toolFailure, toolResponse } from '@/app/mcp/mcp-responses';
import { toolList } from '@/app/mcp/tool-contracts';
import { present } from '@/app/mcp/tool-presenter';
import { invokeTool } from '@/app/mcp/tool-router';
import type { CompositionService } from '@/app/studio-service';
import type { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';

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

export interface McpMessage {
  id?: unknown;
  method: string;
  params?: {
    arguments?: Record<string, unknown>;
    name?: string;
    protocolVersion?: string;
  };
}

/**
 * Runs a Studio program for the authenticated user of the current request.
 */
export type ProvideStudio = <Value, Failure>(effect: Effect.Effect<Value, Failure, CompositionService>) => Effect.Effect<Value, AuthenticationError | Failure | ValidationError>;

/**
 * The JSON-RPC `result` object of a supported method.
 */
type McpResult = object;

/**
 * The parameters of a JSON-RPC message, defaulted to an empty object when absent.
 */
type McpParams = NonNullable<McpMessage['params']>;

/**
 * Marks a method as supported by wrapping its JSON-RPC result.
 */
const supported = (result: McpResult) => {
  return Option.some(result);
};

/**
 * Invokes a tool for the current user and presents its data for the MCP transport.
 */
const invokeAndPresent = Effect.fnUntraced(function* (name: string, input: Record<string, unknown>, origin: string, provide: ProvideStudio) {
  const data = yield* provide(invokeTool(name, input));

  return yield* present(data, origin);
});

/**
 * Logs the failure of an attachment call; other tool failures are already visible in the tool result.
 */
const logToolFailure = (name: string, failure: InboundFailure | StudioFailure) => {
  if (name !== ATTACH_IMAGE_TOOL) {
    return Effect.void;
  }

  return Console.warn(JSON.stringify(attachmentFailedEvent(failure)));
};

/**
 * Runs a `tools/call` request; tool failures become an MCP error result instead of a JSON-RPC error.
 */
const callTool = Effect.fnUntraced(function* (params: McpParams, origin: string, provide: ProvideStudio) {
  const name = params.name ?? '';
  const input = params.arguments ?? {};

  if (name === ATTACH_IMAGE_TOOL) {
    yield* Console.info(JSON.stringify(attachmentStarted(params.arguments?.file)));
  }

  const outcome = yield* Effect.result(invokeAndPresent(name, input, origin, provide));

  if (Result.isFailure(outcome)) {
    yield* logToolFailure(name, outcome.failure);

    return toolFailure(name, outcome.failure);
  }

  const response = toolResponse(name, outcome.success);
  yield* Console.info(JSON.stringify(toolCompletedEvent(name, outcome.success, response)));

  return response;
});

/**
 * The protocol version to answer with: the client's requested version, or the default when it sent none.
 */
const negotiatedProtocolVersion = (requested: string | undefined) => {
  if (requested === undefined || requested === '') {
    return DEFAULT_PROTOCOL_VERSION;
  }

  return requested;
};

/**
 * The `initialize` result: server identity, tool capability and negotiated protocol version.
 */
const describeServer = (params: McpParams) => {
  return {
    capabilities: { tools: {} },
    protocolVersion: negotiatedProtocolVersion(params.protocolVersion),
    serverInfo: { name: 'flux-person-compose-studio', version: '1.0.0' },
  };
};

/**
 * Answers the discovery and listing methods, which need neither a user nor Studio data.
 */
const describeCapabilities = (method: string, params: McpParams) => {
  switch (method) {
    case 'initialize': {
      return supported(describeServer(params));
    }

    case 'resources/list': {
      return supported({ resources: [] });
    }

    case 'server/discover': {
      return supported({ capabilities: { tools: {} }, resultType: 'complete', supportedVersions: [DISCOVERY_PROTOCOL_VERSION] });
    }

    case 'tools/list': {
      return supported({ tools: toolList() });
    }

    default: {
      return Option.none<McpResult>();
    }
  }
};

/**
 * Answers one JSON-RPC request; `Option.none()` means the method is not supported.
 */
export const handleMcp = Effect.fnUntraced(function* (message: McpMessage, origin: string, provide: ProvideStudio) {
  const { method, params = {} } = message;
  const capabilities = describeCapabilities(method, params);

  if (Option.isSome(capabilities)) {
    return capabilities;
  }

  yield* Effect.fromResult(requireSupportedResourceMethod(method));

  if (method !== 'tools/call') {
    return Option.none<McpResult>();
  }

  return supported(yield* callTool(params, origin, provide));
});
