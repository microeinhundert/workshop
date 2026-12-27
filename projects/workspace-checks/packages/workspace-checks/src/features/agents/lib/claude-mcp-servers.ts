import { Effect, Schema } from 'effect';

import { McpServersSchema } from '#src/features/agents/lib/mcp-server.ts';

/**
 * Claude Code's `.mcp.json`: a JSON document whose `mcpServers` member holds the servers by name.
 */
const ClaudeConfigSchema = Schema.Struct({
  mcpServers: McpServersSchema,
});

/**
 * Decodes the text of `.mcp.json`.
 */
const decodeClaude = Schema.decodeEffect(Schema.fromJsonString(ClaudeConfigSchema));

/**
 * The servers `.mcp.json` declares.
 */
export const claudeServers = (text: string) => {
  return Effect.map(decodeClaude(text), ({ mcpServers }) => {
    return mcpServers;
  });
};
