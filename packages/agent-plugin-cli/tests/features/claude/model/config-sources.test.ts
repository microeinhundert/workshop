import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, type Schema } from 'effect';

import { configSources } from '#src/features/claude/model/config-sources.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual } from '#tests/helpers/claude-check.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The kind of configuration the tests read, the MCP servers.
 */
const KIND = {
  code: 'mcp',
  field: 'mcpServers',
  file: '.mcp.json',
};

/**
 * Reads the configuration of a plugin of the given files whose manifest holds the given fields.
 */
const read = (
  manifest: Schema.JsonObject,
  files: {
    readonly [path: string]: SnapshotContent;
  },
) => {
  return Effect.map(snapshotOf(files), (snapshot) => {
    const sources = configSources(snapshot, manifest, KIND);

    return {
      brief: briefOf(sources.diagnostics),
      sources: Array.map(sources.sources, (source) => {
        return `${source.origin} ${source.file}`;
      }),
    };
  });
};

describe('Config sources', () => {
  it.effect('reads nothing of a plugin without configuration', () => {
    return expectEqual(read({}, {}), {
      brief: [],
      sources: [],
    });
  });

  it.effect('reads the default file', () => {
    return expectEqual(
      read(
        {},
        {
          '.mcp.json': {
            alpha: 1,
          },
        },
      ),
      {
        brief: [],
        sources: ['file .mcp.json'],
      },
    );
  });

  it.effect('reads an inline object after the files', () => {
    return Effect.gen(function* () {
      const result = yield* read(
        {
          mcpServers: {
            alpha: {},
          },
        },
        {
          '.mcp.json': {},
        },
      );

      assert.deepStrictEqual(result, {
        brief: [],
        sources: ['file .mcp.json', `inline ${CLAUDE_MANIFEST}`],
      });
    });
  });

  it.effect('reads the files a declared path names, each once', () => {
    return Effect.gen(function* () {
      const result = yield* read(
        {
          mcpServers: ['./.mcp.json', './other.json', './other.json'],
        },
        {
          '.mcp.json': {},
          'other.json': {},
        },
      );

      assert.deepStrictEqual(result, {
        brief: [],
        sources: ['file .mcp.json', 'file other.json'],
      });
    });
  });

  it.effect('refuses a declared path that is a folder or no JSON file', () => {
    return Effect.gen(function* () {
      const result = yield* read(
        {
          mcpServers: ['./dir', './note.md'],
        },
        {
          'dir/x.json': {},
          'note.md': 'x',
        },
      );

      assert.deepStrictEqual(result, {
        brief: [`error mcp_path_not_json ${CLAUDE_MANIFEST}`, `error mcp_path_not_json ${CLAUDE_MANIFEST}`],
        sources: [],
      });
    });
  });

  it.effect('reports a declared path that does not exist, from the component path rules', () => {
    return Effect.gen(function* () {
      const result = yield* read(
        {
          mcpServers: './missing.json',
        },
        {},
      );

      assert.deepStrictEqual(result, {
        brief: [`error component_path_not_found ${CLAUDE_MANIFEST}`],
        sources: [],
      });
    });
  });

  it.effect("reports a file that is malformed, no object, not UTF-8 or a folder under the kind's codes", () => {
    return Effect.gen(function* () {
      yield* expectEqual(
        read(
          {},
          {
            '.mcp.json': '{',
          },
        ),
        {
          brief: ['error mcp_json_malformed .mcp.json'],
          sources: [],
        },
      );
      yield* expectEqual(
        read(
          {},
          {
            '.mcp.json': '[]',
          },
        ),
        {
          brief: ['error mcp_wrong_type .mcp.json'],
          sources: [],
        },
      );
      yield* expectEqual(
        read(
          {},
          {
            '.mcp.json': new Uint8Array([0xff, 0xfe]),
          },
        ),
        {
          brief: ['error mcp_unreadable .mcp.json'],
          sources: [],
        },
      );
      yield* expectEqual(
        read(
          {},
          {
            '.mcp.json/x': '{}',
          },
        ),
        {
          brief: ['error mcp_not_file .mcp.json'],
          sources: [],
        },
      );
    });
  });
});
