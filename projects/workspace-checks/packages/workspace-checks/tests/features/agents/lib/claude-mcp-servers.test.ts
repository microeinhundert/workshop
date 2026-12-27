import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { claudeServers } from '#src/features/agents/lib/claude-mcp-servers.ts';

describe('MCP servers of a Claude Code configuration', () => {
  it.effect('reads the servers and leaves out what only Claude Code reads', () => {
    return Effect.gen(function* () {
      const servers = yield* claudeServers('{"mcpServers":{"docs":{"type":"http","url":"https://docs.example/mcp"},"local":{"alwaysLoad":true,"args":["-c"],"command":"sh"}}}');

      assert.deepStrictEqual(servers, {
        docs: {
          url: 'https://docs.example/mcp',
        },
        local: {
          args: ['-c'],
          command: 'sh',
        },
      });
    });
  });
});
