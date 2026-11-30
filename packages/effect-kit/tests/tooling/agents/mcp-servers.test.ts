import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, Record } from 'effect';

import { unindent } from '#src/shared/lib/unindent.ts';
import { claudeServers, codexServers } from '#tooling/agents/mcp-servers.ts';

/**
 * The repository root, five folders above this file's folder.
 */
const REPOSITORY_ROOT = ['..', '..', '..', '..', '..'];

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

layer(NodeServices.layer)('MCP server configurations', (it) => {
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

  it.effect('reads the servers of a Claude Code configuration and leaves out what only Claude Code reads', () => {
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

  it.effect('declare the same servers with the same addresses, commands and arguments for Claude Code and Codex', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = path.join(import.meta.dirname, ...REPOSITORY_ROOT);
      const claudeText = yield* fileSystem.readFileString(path.join(root, '.mcp.json'));
      const codexText = yield* fileSystem.readFileString(path.join(root, '.codex', 'config.toml'));
      const claude = yield* claudeServers(claudeText);
      const codex = yield* codexServers(codexText);

      assert.isNotEmpty(Record.keys(claude));
      assert.deepStrictEqual(claude, codex);
    });
  });
});
