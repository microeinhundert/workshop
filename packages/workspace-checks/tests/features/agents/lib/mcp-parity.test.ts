import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Schema, String } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { runConfig } from '#src/features/testing/lib/check-runs.ts';
import { type FileTree, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

/**
 * The root manifest of a repository without workspaces.
 */
const ROOT_MANIFEST = {
  name: 'root',
  workspaces: [],
};

/**
 * A configuration that places `mcp-parity` with the given options.
 */
const parityConfig = (options: Schema.Json = {}) => {
  return {
    checks: [
      {
        id: 'mcp',
        options,
        use: 'mcp-parity',
      },
    ],
  };
};

/**
 * A Claude Code configuration with a remote and a local server.
 */
const CLAUDE_CONFIG = {
  mcpServers: {
    docs: {
      type: 'http',
      url: 'https://docs.example/mcp',
    },
    local: {
      args: ['-c', 'serve'],
      command: 'sh',
    },
  },
};

/**
 * The Codex configuration with the same servers.
 */
const CODEX_CONFIG = unindent`
  [mcp_servers.docs]
  url = "https://docs.example/mcp"

  [mcp_servers.local]
  command = "sh"
  args = ["-c", "serve"]
`;

/**
 * The Violations `mcp-parity` finds in a repository with the given files, as message, fix and subject.
 */
const parityFindings = Effect.fnUntraced(function* (files: FileTree) {
  const root = yield* temporaryRepository({
    'package.json': ROOT_MANIFEST,
    ...files,
  });

  const run = yield* runConfig(root);

  return run.newViolations;
});

layer(NodeServices.layer)('mcp-parity', (it) => {
  it.effect('finds nothing when both files declare the same servers', () => {
    return Effect.gen(function* () {
      const violations = yield* parityFindings({
        '.codex/config.toml': CODEX_CONFIG,
        '.mcp.json': CLAUDE_CONFIG,
        'workspace-checks.config.json': parityConfig(),
      });

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('reports a server only one of the files declares, naming the file it is missing from', () => {
    return Effect.gen(function* () {
      const violations = yield* parityFindings({
        '.codex/config.toml': '[mcp_servers.docs]\nurl = "https://docs.example/mcp"\n',
        '.mcp.json': CLAUDE_CONFIG,
        'workspace-checks.config.json': parityConfig(),
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('mcp'),
          fix: 'Declare `local` in .codex/config.toml as .mcp.json declares it, or remove it from .mcp.json.',
          message: 'The MCP server `local` is declared in .mcp.json but not in .codex/config.toml, so the two agents see different servers.',
          subject: 'local',
        },
      ]);
    });
  });

  it.effect('reports a server both files declare with a different address, command or arguments', () => {
    return Effect.gen(function* () {
      const violations = yield* parityFindings({
        '.codex/config.toml': String.replace(CODEX_CONFIG, '"serve"', '"run"'),
        '.mcp.json': CLAUDE_CONFIG,
        'workspace-checks.config.json': parityConfig(),
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('mcp'),
          fix: 'Give `local` the same address, command and arguments in .mcp.json and .codex/config.toml.',
          message: 'The MCP server `local` starts differently in .mcp.json and .codex/config.toml, so the two agents run different servers.',
          subject: 'local',
        },
      ]);
    });
  });

  it.effect('compares the two files its options name', () => {
    return Effect.gen(function* () {
      const violations = yield* parityFindings({
        'agents/claude.json': CLAUDE_CONFIG,
        'agents/codex.toml': '',
        'workspace-checks.config.json': parityConfig({
          claude: 'agents/claude.json',
          codex: 'agents/codex.toml',
        }),
      });

      assert.deepStrictEqual(
        Array.map(violations, (violation) => {
          return violation.message;
        }),
        [
          'The MCP server `docs` is declared in agents/claude.json but not in agents/codex.toml, so the two agents see different servers.',
          'The MCP server `local` is declared in agents/claude.json but not in agents/codex.toml, so the two agents see different servers.',
        ],
      );
    });
  });

  it.effect('reports a server only the Codex configuration declares', () => {
    return Effect.gen(function* () {
      const violations = yield* parityFindings({
        '.codex/config.toml': `${CODEX_CONFIG}\n[mcp_servers.extra]\nurl = "https://extra.example/mcp"\n`,
        '.mcp.json': CLAUDE_CONFIG,
        'workspace-checks.config.json': parityConfig(),
      });

      assert.deepStrictEqual(
        Array.map(violations, (violation) => {
          return violation.message;
        }),
        ['The MCP server `extra` is declared in .codex/config.toml but not in .mcp.json, so the two agents see different servers.'],
      );
    });
  });

  it.effect('fails on a configuration it cannot read instead of passing it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.codex/config.toml': '[mcp_servers.docs]\nenabled = true\n',
        '.mcp.json': CLAUDE_CONFIG,
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': parityConfig(),
      });

      const failure = yield* Effect.flip(runConfig(root));

      assert.isTrue(Schema.isSchemaError(failure));
    });
  });
});
