import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkMcpServers } from '#src/features/claude/model/mcp-rules.ts';
import { MCP_FILE, servers } from '#tests/helpers/claude-mcp.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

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
