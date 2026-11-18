import { Effect } from 'effect';

import { requireSupportedResourceMethod } from '@/app/http/request-guards';
import { attachmentStarted, toolFailure, toolResponse } from '@/app/mcp/mcp-responses';
import { toolList } from '@/app/mcp/tool-contracts';
import { present } from '@/app/mcp/tool-presenter';
import { invokeTool } from '@/app/mcp/tool-router';
import type { CompositionService } from '@/app/studio-service';

export interface McpMessage {
  id?: unknown;
  method: string;
  params?: {
    arguments?: Record<string, unknown>;
    name?: string;
    protocolVersion?: string;
  };
}

export function handleMcp(
  message: McpMessage,
  origin: string,
  provide: <A, E>(effect: Effect.Effect<A, E, CompositionService>) => Effect.Effect<A, E | import('@/app/http/errors').AuthenticationError | import('@/shared/model/domain-errors').ValidationError>,
) {
  return Effect.gen(function* () {
    const { method, params = {} } = message;
    if (method === 'server/discover') {
      return {
        resultType: 'complete',
        supportedVersions: ['2026-07-28'],
        capabilities: { tools: {} },
      };
    }
    if (method === 'initialize') {
      return {
        protocolVersion: params.protocolVersion || '2025-11-25',
        serverInfo: { name: 'flux-person-compose-studio', version: '1.0.0' },
        capabilities: { tools: {} },
      };
    }
    if (method === 'tools/list') {
      return { tools: toolList() };
    }
    if (method === 'resources/list') {
      return { resources: [] };
    }
    yield* Effect.fromResult(requireSupportedResourceMethod(method));
    if (method !== 'tools/call') {
      return undefined;
    }
    const name = params.name || '';
    if (name === 'compose_attach_image') {
      yield* Effect.sync(() => {
        attachmentStarted(params.arguments?.file);
      });
    }
    return yield* provide(invokeTool(name, params.arguments || {})).pipe(
      Effect.flatMap((data) => {
        return present(data, origin);
      }),
      Effect.match({
        onFailure: (error) => toolFailure(name, error),
        onSuccess: (data) => toolResponse(name, data),
      }),
    );
  });
}
