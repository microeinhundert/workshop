import { Effect, type Schema } from 'effect';

import { checkMcpServers } from '#src/features/claude/model/mcp-rules.ts';
import { briefOf } from '#tests/helpers/claude-check.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The default MCP file of a plugin.
 */
export const MCP_FILE = '.mcp.json';

/**
 * Checks the servers of a `.mcp.json` that wraps them in `mcpServers`.
 */
export const servers = (map: Schema.Json) => {
  return Effect.map(
    snapshotOf({
      [MCP_FILE]: {
        mcpServers: map,
      },
    }),
    (snapshot) => {
      const result = checkMcpServers(snapshot, {});

      return {
        brief: briefOf(result.diagnostics),
        remote: result.remote,
        servers: result.servers,
      };
    },
  );
};
