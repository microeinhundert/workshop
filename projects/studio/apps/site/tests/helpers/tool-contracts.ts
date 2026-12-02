import { Array, Effect } from 'effect';
import { McpProtocol, McpTest } from 'effect/ai';

import { studioTools } from '#src/app/mcp/mcp-server.ts';

/**
 * Lists the published MCP contracts of every tool through an in-memory MCP client of the Studio's tool registrations.
 */
export const publishedTools = Effect.gen(function* () {
  const client = yield* McpTest.makeClient(studioTools, {
    protocols: [McpProtocol.v2026_07_28],
  });

  const { tools } = yield* client.listTools();

  return tools;
});

/**
 * Published MCP contract of one tool, or nothing when no tool of that name is published.
 */
export const toolContract = Effect.fn('toolContract')(function* (name: string) {
  const tools = yield* publishedTools;

  return Array.findFirst(tools, (tool) => {
    return tool.name === name;
  });
});
