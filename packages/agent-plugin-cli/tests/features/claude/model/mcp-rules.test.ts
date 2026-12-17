import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { checkMcpServers } from '#src/features/claude/model/mcp-rules.ts';
import { briefOf } from '#tests/helpers/claude-check.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The default MCP file of a plugin.
 */
const MCP_FILE = '.mcp.json';

/**
 * Checks the servers of a `.mcp.json` that wraps them in `mcpServers`.
 */
const servers = (map: Schema.Json) => {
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

describe('MCP rules', () => {
  it.effect('reads nothing of a plugin without servers', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({});

      assert.deepStrictEqual(checkMcpServers(snapshot, {}), {
        diagnostics: [],
        remote: false,
        servers: [],
      });
    });
  });

  describe('local servers', () => {
    it.effect('accepts a server with a command, typed stdio or not', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {
            command: 'node',
          },
          beta: {
            command: 'node',
            type: 'stdio',
          },
        });

        assert.deepStrictEqual(result, {
          brief: [],
          remote: false,
          servers: ['alpha', 'beta'],
        });
      });
    });

    it.effect('refuses a server without a command or with a command that is no string', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {},
          beta: {
            command: 1,
          },
          gamma: {
            type: 'stdio',
          },
        });

        assert.deepStrictEqual(result, {
          brief: [`error mcp_server_command_missing ${MCP_FILE}`, `error mcp_server_command_wrong_type ${MCP_FILE}`, `error mcp_server_command_missing ${MCP_FILE}`],
          remote: false,
          servers: [],
        });
      });
    });

    it.effect('refuses a server with a url and no type, which Claude Code reads as a local server and drops', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {
            command: 'node',
            url: 'https://example.com',
          },
        });

        assert.deepStrictEqual(result, {
          brief: [`error mcp_server_type_missing ${MCP_FILE}`],
          remote: false,
          servers: [],
        });
      });
    });

    it.effect('keeps the url of a typed stdio server out of the type rule', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {
            command: 'node',
            type: 'stdio',
            url: 'https://example.com',
          },
        });

        assert.deepStrictEqual(result.brief, []);
      });
    });
  });
});
