import { Console, Effect, Option, Result } from 'effect';

import type { AuthenticationError } from '@/app/http/errors';
import { requireSupportedResourceMethod } from '@/app/http/request-guards';
import { attachmentFailedEvent, attachmentStarted, toolCompletedEvent, toolFailure, toolResponse } from '@/app/mcp/mcp-responses';
import { toolList } from '@/app/mcp/tool-contracts';
import { present } from '@/app/mcp/tool-presenter';
import { invokeTool } from '@/app/mcp/tool-router';
import type { CompositionService } from '@/app/studio-service';
import type { ValidationError } from '@/shared/model/domain-errors';

const ATTACH_IMAGE_TOOL = 'compose_attach_image';

const DEFAULT_PROTOCOL_VERSION = '2025-11-25';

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

/** Runs a Studio program for the authenticated user of the current request. */
export type ProvideStudio = <Value, Failure>(effect: Effect.Effect<Value, Failure, CompositionService>) => Effect.Effect<Value, AuthenticationError | Failure | ValidationError>;

/** The JSON-RPC `result` object of a supported method. */
type McpResult = object;

const supported = (result: McpResult) => {
  return Option.some(result);
};

const invokeAndPresent = Effect.fnUntraced(function* (name: string, input: Record<string, unknown>, origin: string, provide: ProvideStudio) {
  const data = yield* provide(invokeTool(name, input));
  return yield* present(data, origin);
});

const callTool = Effect.fnUntraced(function* (params: NonNullable<McpMessage['params']>, origin: string, provide: ProvideStudio) {
  const name = params.name ?? '';
  const input = params.arguments ?? {};
  if (name === ATTACH_IMAGE_TOOL) {
    yield* Console.info(JSON.stringify(attachmentStarted(params.arguments?.file)));
  }
  const outcome = yield* Effect.result(invokeAndPresent(name, input, origin, provide));
  if (Result.isFailure(outcome)) {
    if (name === ATTACH_IMAGE_TOOL) {
      yield* Console.warn(JSON.stringify(attachmentFailedEvent(outcome.failure)));
    }
    return toolFailure(name, outcome.failure);
  }
  const response = toolResponse(name, outcome.success);
  yield* Console.info(JSON.stringify(toolCompletedEvent(name, outcome.success, response)));
  return response;
});

const negotiatedProtocolVersion = (requested: string | undefined) => {
  if (requested === undefined || requested === '') {
    return DEFAULT_PROTOCOL_VERSION;
  }
  return requested;
};

const describeServer = (params: NonNullable<McpMessage['params']>) => {
  return {
    capabilities: { tools: {} },
    protocolVersion: negotiatedProtocolVersion(params.protocolVersion),
    serverInfo: { name: 'flux-person-compose-studio', version: '1.0.0' },
  };
};

/** Answers one JSON-RPC request; `Option.none()` means the method is not supported. */
export const handleMcp = Effect.fnUntraced(function* (message: McpMessage, origin: string, provide: ProvideStudio) {
  const { method, params = {} } = message;
  if (method === 'server/discover') {
    return supported({ capabilities: { tools: {} }, resultType: 'complete', supportedVersions: [DISCOVERY_PROTOCOL_VERSION] });
  }
  if (method === 'initialize') {
    return supported(describeServer(params));
  }
  if (method === 'tools/list') {
    return supported({ tools: toolList() });
  }
  if (method === 'resources/list') {
    return supported({ resources: [] });
  }
  yield* Effect.fromResult(requireSupportedResourceMethod(method));
  if (method !== 'tools/call') {
    return Option.none<McpResult>();
  }
  return supported(yield* callTool(params, origin, provide));
});
