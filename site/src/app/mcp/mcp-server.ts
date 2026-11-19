import { Layer } from 'effect';
import { McpProtocol, McpServer, Toolkit } from 'effect/ai';

import { contentTools } from '@/app/mcp/content-tools';
import { callerMiddleware } from '@/app/mcp/mcp-caller';
import {
  ComposeCreate,
  ComposeDeleteBulk,
  ComposeDeleteGeneration,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerations,
  ComposeHistory,
  ComposeOpen,
  ComposePoll,
  ComposeRemoveReference,
  ComposeStatus,
  ComposeUpdate,
} from '@/app/mcp/tool-definitions';
import { respond, TOOL_OPERATIONS } from '@/app/mcp/tool-operations';

/**
 * The tools whose results are plain JSON: the structured content, and its JSON text as the summary.
 */
const JsonTools = Toolkit.make(
  ComposeOpen,
  ComposeStatus,
  ComposeCreate,
  ComposeGenerations,
  ComposeDeleteGeneration,
  ComposeRemoveReference,
  ComposeUpdate,
  ComposeHistory,
  ComposeEdit,
  ComposeGenerate,
  ComposePoll,
  ComposeDeleteBulk,
);

/**
 * Each JSON tool runs its operation for the caller of the request.
 */
const jsonToolHandlers = JsonTools.toLayer({
  compose_create: (input) => {
    return respond(TOOL_OPERATIONS.compose_create, input);
  },
  compose_delete_bulk: (input) => {
    return respond(TOOL_OPERATIONS.compose_delete_bulk, input);
  },
  compose_delete_generation: (input) => {
    return respond(TOOL_OPERATIONS.compose_delete_generation, input);
  },
  compose_edit: (input) => {
    return respond(TOOL_OPERATIONS.compose_edit, input);
  },
  compose_generate: (input) => {
    return respond(TOOL_OPERATIONS.compose_generate, input);
  },
  compose_generations: (input) => {
    return respond(TOOL_OPERATIONS.compose_generations, input);
  },
  compose_history: (input) => {
    return respond(TOOL_OPERATIONS.compose_history, input);
  },
  compose_open: (input) => {
    return respond(TOOL_OPERATIONS.compose_open, input);
  },
  compose_poll: (input) => {
    return respond(TOOL_OPERATIONS.compose_poll, input);
  },
  compose_remove_reference: (input) => {
    return respond(TOOL_OPERATIONS.compose_remove_reference, input);
  },
  compose_status: (input) => {
    return respond(TOOL_OPERATIONS.compose_status, input);
  },
  compose_update: (input) => {
    return respond(TOOL_OPERATIONS.compose_update, input);
  },
});

/**
 * Every public tool, registered on the MCP server.
 */
export const studioTools = Layer.mergeAll(McpServer.toolkit(JsonTools).pipe(Layer.provide(jsonToolHandlers)), contentTools);

/**
 * The stateless MCP endpoint at `POST /mcp`: each request runs its own server for protocol 2026-07-28, and every
 * tool call runs as the request's signed-in user.
 */
export const mcpRoutes = McpServer.layerHttpRequestScoped({
  name: 'flux-person-compose-studio',
  path: '/mcp',
  protocols: [McpProtocol.v2026_07_28],
  registrations: Layer.mergeAll(studioTools, callerMiddleware),
  version: '1.0.0',
});
