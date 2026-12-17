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

describe('MCP rules (remote servers)', () => {
  describe('remote servers', () => {
    it.effect('accepts http, sse and ws servers with a URL and marks the plugin remote', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {
            type: 'http',
            url: 'https://example.com/mcp',
          },
          beta: {
            type: 'sse',
            url: 'https://example.com/sse',
          },
          gamma: {
            type: 'ws',
            url: 'wss://example.com',
          },
        });

        assert.deepStrictEqual(result, {
          brief: [],
          remote: true,
          servers: ['alpha', 'beta', 'gamma'],
        });
      });
    });

    it.effect('refuses a remote server without a URL, with a URL that is no string or no absolute URL', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {
            type: 'http',
          },
          beta: {
            type: 'http',
            url: 1,
          },
          gamma: {
            type: 'sse',
            url: 'example.com/mcp',
          },
        });

        assert.deepStrictEqual(result, {
          brief: [`error mcp_server_url_missing ${MCP_FILE}`, `error mcp_server_url_missing ${MCP_FILE}`, `error mcp_server_url_invalid ${MCP_FILE}`],
          remote: false,
          servers: [],
        });
      });
    });

    it.effect('warns of an http URL to another machine but not to the loopback', () => {
      return Effect.gen(function* () {
        const insecure = yield* servers({
          alpha: {
            type: 'http',
            url: 'http://example.com',
          },
        });

        const loopback = yield* servers({
          alpha: {
            type: 'http',
            url: 'http://localhost:3000',
          },
          beta: {
            type: 'http',
            url: 'http://127.0.0.1/x',
          },
          gamma: {
            type: 'sse',
            url: 'http://[::1]:8080',
          },
        });

        assert.deepStrictEqual(insecure, {
          brief: [`warning mcp_server_url_insecure ${MCP_FILE}`],
          remote: true,
          servers: ['alpha'],
        });
        assert.deepStrictEqual(loopback, {
          brief: [],
          remote: true,
          servers: ['alpha', 'beta', 'gamma'],
        });
      });
    });

    it.effect('does not count a remote server that is dropped', () => {
      return Effect.gen(function* () {
        const result = yield* servers({
          alpha: {
            type: 'http',
          },
          beta: {
            command: 'node',
          },
        });

        assert.isFalse(result.remote);
        assert.deepStrictEqual(result.servers, ['beta']);
      });
    });
  });
});
