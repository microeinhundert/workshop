import { Array, Effect, Option } from 'effect';
import { McpProtocol, McpTest } from 'effect/ai';

import { studioTools } from '@/app/mcp/mcp-server';

/**
 * Lists the published MCP contracts of every tool through an in-memory MCP client of the Studio's tool registrations.
 */
export const publishedTools = Effect.gen(function* () {
  const client = yield* McpTest.makeClient(studioTools, { protocols: [McpProtocol.v2026_07_28] });
  const { tools } = yield* client.listTools();

  return tools;
});

/**
 * Published MCP contract of one tool, untyped so tests can probe its JSON schema.
 */
export const toolContract = Effect.fn('toolContract')(function* (name: string) {
  const tools = yield* publishedTools;

  const contract: any = Option.getOrUndefined(
    Array.findFirst(tools, (tool) => {
      return tool.name === name;
    }),
  );

  return contract;
});
