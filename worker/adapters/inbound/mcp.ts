import { Effect } from 'effect';
import { toolResponse, toolFailure, attachmentStarted } from './mcp-responses.ts';
import { requireSupportedResourceMethod } from './guards.ts';
import { toolList } from './tool-contracts.ts';
import { invokeTool } from './tool-router.ts';
import { present } from './tool-presenter.ts';
import type { CompositionService } from '../../application/composition-service.ts';
export interface McpMessage {
  id?: unknown;
  method: string;
  params?: {
    protocolVersion?: string;
    name?: string;
    arguments?: Record<string, unknown>;
  };
}
export function handleMcp(
  message: McpMessage,
  origin: string,
  provide: <A, E>(
    effect: Effect.Effect<A, E, CompositionService>,
  ) => Effect.Effect<
    A,
    | E
    | import('./errors.ts').AuthenticationError
    | import('../../domain/errors.ts').ValidationError
  >,
) {
  return Effect.gen(function* () {
    const { method, params = {} } = message;
    if (method === 'server/discover')
      return {
        resultType: 'complete',
        supportedVersions: ['2026-07-28'],
        capabilities: { tools: {} },
      };
    if (method === 'initialize')
      return {
        protocolVersion: params.protocolVersion || '2025-11-25',
        serverInfo: { name: 'flux-person-compose-studio', version: '1.0.0' },
        capabilities: { tools: {} },
      };
    if (method === 'tools/list') return { tools: toolList() };
    if (method === 'resources/list') return { resources: [] };
    yield* Effect.fromResult(requireSupportedResourceMethod(method));
    if (method !== 'tools/call') return undefined;
    const name = params.name || '';
    if (name === 'compose_attach_image')
      yield* Effect.sync(() => attachmentStarted(params.arguments?.file));
    return yield* provide(invokeTool(name, params.arguments || {})).pipe(
      Effect.flatMap((data) => present(data, origin)),
      Effect.match({
        onSuccess: (data) => toolResponse(name, data),
        onFailure: (error) => toolFailure(name, error),
      }),
    );
  });
}
