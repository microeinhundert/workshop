import { assert, describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { checkLspServers } from '#src/features/claude/model/lsp-rules.ts';
import { briefOf, CLAUDE_MANIFEST } from '#tests/helpers/claude-check.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The default language server file of a plugin.
 */
const LSP_FILE = '.lsp.json';

/**
 * Checks the servers of an `.lsp.json`.
 */
const servers = (map: Schema.Json) => {
  return Effect.map(
    snapshotOf({
      [LSP_FILE]: map,
    }),
    (snapshot) => {
      const result = checkLspServers(snapshot, {});

      return {
        brief: briefOf(result.diagnostics),
        servers: result.servers,
      };
    },
  );
};

describe('LSP rules', () => {
  it.effect('reads nothing of a plugin without language servers', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({});

      assert.deepStrictEqual(checkLspServers(snapshot, {}), {
        diagnostics: [],
        servers: [],
      });
    });
  });

  it.effect('accepts a server with a command and the extensions it serves', () => {
    return Effect.gen(function* () {
      const result = yield* servers({
        ts: {
          command: 'tsserver',
          extensionToLanguage: {
            '.ts': 'typescript',
          },
        },
      });

      assert.deepStrictEqual(result, {
        brief: [],
        servers: ['ts'],
      });
    });
  });

  it.effect('warns of a server without a command or without extensions and leaves it out of the list', () => {
    return Effect.gen(function* () {
      const result = yield* servers({
        alpha: {
          extensionToLanguage: {
            '.a': 'a',
          },
        },
        beta: {
          command: 'b',
        },
        gamma: {
          command: 1,
          extensionToLanguage: [],
        },
      });

      assert.deepStrictEqual(result, {
        brief: [`warning lsp_server_command_missing ${LSP_FILE}`, `warning lsp_server_extensions_missing ${LSP_FILE}`, `warning lsp_server_command_missing ${LSP_FILE}`, `warning lsp_server_extensions_missing ${LSP_FILE}`],
        servers: [],
      });
    });
  });

  it.effect('warns of a server that is no object', () => {
    return Effect.gen(function* () {
      const result = yield* servers({
        alpha: 'x',
      });

      assert.deepStrictEqual(result, {
        brief: [`warning lsp_server_wrong_type ${LSP_FILE}`],
        servers: [],
      });
    });
  });

  it.effect('reads inline servers under the manifest and a declared file, with each name once', () => {
    return Effect.gen(function* () {
      const server = {
        command: 'x',
        extensionToLanguage: {
          '.x': 'x',
        },
      };

      const snapshot = yield* snapshotOf({
        [LSP_FILE]: {
          alpha: server,
        },
        'more.json': {
          alpha: server,
          beta: {
            command: 'b',
          },
        },
      });

      const result = checkLspServers(snapshot, {
        lspServers: './more.json',
      });

      assert.deepStrictEqual(briefOf(result.diagnostics), ['warning lsp_server_extensions_missing more.json']);
      assert.deepStrictEqual(result.servers, ['alpha']);

      const inline = checkLspServers(snapshot, {
        lspServers: {
          gamma: {},
        },
      });

      assert.deepStrictEqual(briefOf(inline.diagnostics), [`warning lsp_server_command_missing ${CLAUDE_MANIFEST}`, `warning lsp_server_extensions_missing ${CLAUDE_MANIFEST}`]);
    });
  });
});
