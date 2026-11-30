import { Layer } from 'effect';
import { McpProtocol, McpServer, Toolkit } from 'effect/ai';

import { contentTools } from '#src/app/mcp/content-tools.ts';
import { callerMiddleware, respond } from '#src/app/mcp/mcp-caller.ts';
import { ComposeAttachSnapshot, SnapshotSaved, SnapshotSearch } from '#src/app/mcp/snapshot-tool-definitions.ts';
import {
  ComposeCreate,
  ComposeDeleteGeneration,
  ComposeDeleteGroup,
  ComposeDraftState,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerations,
  ComposeHistory,
  ComposeOpen,
  ComposePoll,
  ComposeRemoveReference,
  ComposeRepeat,
  ComposeStageCatalog,
  ComposeStatus,
  ComposeUpdate,
} from '#src/app/mcp/tool-definitions.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import { SNAPSHOT_TOOL_VIEWS } from '#src/app/views/snapshot-tool-views.ts';
import { PlatformRoute } from '#src/shared/model/routes/platform-route.ts';

/**
 * The tools whose results are plain JSON: the structured content, and its JSON text as the summary.
 */
const JsonTools = Toolkit.make(
  ComposeOpen,
  ComposeStatus,
  ComposeCreate,
  ComposeDraftState,
  ComposeGenerations,
  ComposeDeleteGeneration,
  ComposeRemoveReference,
  ComposeUpdate,
  ComposeHistory,
  ComposeEdit,
  ComposeGenerate,
  ComposeRepeat,
  ComposePoll,
  ComposeDeleteGroup,
  ComposeStageCatalog,
  ComposeAttachSnapshot,
  SnapshotSearch,
  SnapshotSaved,
);

/**
 * Each JSON tool answers with the linked view of its query or command, for the caller of the request.
 */
const jsonToolHandlers = JsonTools.toLayer({
  compose_attach_snapshot: (input) => {
    return respond(SNAPSHOT_TOOL_VIEWS.attachSnapshot, input);
  },
  compose_create: (input) => {
    return respond(LINKED_VIEWS.create, input);
  },
  compose_delete_generation: (input) => {
    return respond(LINKED_VIEWS.deleteGeneration, input);
  },
  compose_delete_group: (input) => {
    return respond(LINKED_VIEWS.deleteGroup, input);
  },
  compose_draft_state: (input) => {
    return respond(LINKED_VIEWS.draftState, input);
  },
  compose_edit: (input) => {
    return respond(LINKED_VIEWS.edit, input);
  },
  compose_generate: (input) => {
    return respond(LINKED_VIEWS.generate, input);
  },
  compose_generations: (input) => {
    return respond(LINKED_VIEWS.listGenerations, input);
  },
  compose_history: (input) => {
    return respond(LINKED_VIEWS.history, input);
  },
  compose_open: (input) => {
    return respond(LINKED_VIEWS.status, input);
  },
  compose_poll: (input) => {
    return respond(LINKED_VIEWS.waitForGeneration, input);
  },
  compose_remove_reference: (input) => {
    return respond(LINKED_VIEWS.removeReference, input);
  },
  compose_repeat: (input) => {
    return respond(LINKED_VIEWS.repeat, input);
  },
  compose_stage_catalog: (input) => {
    return respond(LINKED_VIEWS.stageCatalog, input);
  },
  compose_status: (input) => {
    return respond(LINKED_VIEWS.status, input);
  },
  compose_update: (input) => {
    return respond(LINKED_VIEWS.update, input);
  },
  snapshot_saved: (input) => {
    return respond(SNAPSHOT_TOOL_VIEWS.savedSnapshots, input);
  },
  snapshot_search: (input) => {
    return respond(SNAPSHOT_TOOL_VIEWS.findSnapshots, input);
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
  path: PlatformRoute.routes.Mcp.path,
  protocols: [McpProtocol.v2026_07_28],
  registrations: Layer.mergeAll(studioTools, callerMiddleware),
  version: '1.0.3',
});
