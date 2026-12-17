import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { checkMcpServers } from '#src/features/claude/model/mcp-rules.ts';
import { messagesOf } from '#tests/helpers/check-snapshot.ts';
import { briefOf, CLAUDE_MANIFEST } from '#tests/helpers/claude-check.ts';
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

describe('MCP rules (transports and sources)', () => {
  describe('transports', () => {
    it.effect('refuses an unknown type, a type that is no string and a server that is no object', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {
            command: 'x',
            type: 'bogus',
          },
          beta: {
            type: 1,
          },
          gamma: 'x',
        });

        assert.deepStrictEqual(result.brief, [`error mcp_server_type_unknown ${MCP_FILE}`, `error mcp_server_type_unknown ${MCP_FILE}`, `error mcp_server_wrong_type ${MCP_FILE}`]);
        assert.deepStrictEqual(result.servers, []);
      });
    });

    it.effect('names the server in the message', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [MCP_FILE]: {
            mcpServers: {
              demo: {
                type: 'http',
              },
            },
          },
        });

        const messages = messagesOf(checkMcpServers(snapshot, {}).diagnostics);

        assert.deepStrictEqual(messages, ['mcpServers.demo.url must be a string: a remote server needs the URL it is reached at']);
      });
    });
  });

  describe('where servers are declared', () => {
    it.effect('reads a file that holds the servers without a wrapper', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [MCP_FILE]: {
            alpha: {
              command: 'node',
            },
          },
        });

        assert.deepStrictEqual(checkMcpServers(snapshot, {}).servers, ['alpha']);
      });
    });

    it.effect('reads inline servers beside the default file, with each name once', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [MCP_FILE]: {
            alpha: {
              command: 'node',
            },
          },
        });

        const result = checkMcpServers(snapshot, {
          mcpServers: {
            alpha: {
              command: 'x',
            },
            gamma: {
              command: 'y',
            },
          },
        });

        assert.deepStrictEqual(result.diagnostics, []);
        assert.deepStrictEqual(result.servers, ['alpha', 'gamma']);
      });
    });

    it.effect('reads the servers of a declared file', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          'more.json': {
            mcpServers: {
              alpha: {
                command: 'node',
              },
              beta: {
                type: 'bogus',
              },
            },
          },
        });

        const result = checkMcpServers(snapshot, {
          mcpServers: './more.json',
        });

        assert.deepStrictEqual(briefOf(result.diagnostics), ['error mcp_server_type_unknown more.json']);
        assert.deepStrictEqual(result.servers, ['alpha']);
      });
    });

    it.effect('reports an inline server under the manifest', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({});

        const result = checkMcpServers(snapshot, {
          mcpServers: {
            gamma: {},
          },
        });

        assert.deepStrictEqual(briefOf(result.diagnostics), [`error mcp_server_command_missing ${CLAUDE_MANIFEST}`]);
      });
    });
  });
});
