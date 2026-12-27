import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { codexServers } from '#src/features/agents/lib/codex-mcp-servers.ts';

/**
 * A Codex configuration with a remote and a local server, comments and blank lines.
 */
const CODEX_CONFIG = unindent`
  # Servers.

  [mcp_servers.docs]
  url = "https://docs.example/mcp"

  # Local.
  [mcp_servers.local]
  command = "sh"
  args = ["-c", "exec \\"$(git rev-parse --show-toplevel)/bin/serve\\""]
`;

layer(NodeServices.layer)('MCP servers of a Codex configuration', (it) => {
  it.effect('reads the remote and local servers of a Codex configuration', () => {
    return Effect.gen(function* () {
      const servers = yield* codexServers(CODEX_CONFIG);

      assert.deepStrictEqual(servers, {
        docs: {
          url: 'https://docs.example/mcp',
        },
        local: {
          args: ['-c', 'exec "$(git rev-parse --show-toplevel)/bin/serve"'],
          command: 'sh',
        },
      });
    });
  });

  it.effect('refuses a line of a Codex configuration it does not understand', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(codexServers('[mcp_servers.docs]\nenabled = true'));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });

  it.effect('refuses a key of a server it does not read instead of dropping it', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(codexServers('[mcp_servers.docs]\nurl = "x"\ncwd = "/a"'));

      assert.strictEqual(failure._tag, 'SchemaError');
      assert.include(failure.message, 'cwd');
    });
  });

  it.effect('refuses a value outside a server table', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(codexServers('url = "https://docs.example/mcp"'));

      assert.strictEqual(failure._tag, 'McpConfigInvalid');
    });
  });
});
