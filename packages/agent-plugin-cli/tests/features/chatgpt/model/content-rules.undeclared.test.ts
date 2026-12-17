import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkSnapshot, codesOf, namesOf } from '#tests/helpers/check-snapshot.ts';
import { codexPlugin, portableWith, SKILL_FILES } from '#tests/helpers/content-fixture.ts';
import { MCP_PLUGIN_FILES, PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { mcpPluginSnapshot, pluginSnapshot, snapshotOf, withoutFile } from '#tests/helpers/plugin-snapshot.ts';

describe('readContent undeclared and portable files (through checkPlugin)', () => {
  it.effect('warns about a codex .mcp.json the manifest does not declare', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(
        codexPlugin(
          {},
          {
            ...SKILL_FILES,
            '.mcp.json': MCP_PLUGIN_FILES['mcp.json'],
          },
        ),
      );

      assert.include(codesOf(report.diagnostics), 'undeclared_mcp_manifest_ignored');
      assert.deepStrictEqual(namesOf(report, 'mcpServers'), []);
    });
  });

  it.effect('does not warn about a .mcp.json whose declaration is broken', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(
        codexPlugin(
          {
            mcpServers: './other.json',
          },
          {
            ...SKILL_FILES,
            '.mcp.json': MCP_PLUGIN_FILES['mcp.json'],
          },
        ),
      );

      assert.notInclude(codesOf(report.diagnostics), 'undeclared_mcp_manifest_ignored');
    });
  });

  it.effect('warns about an .app.json the manifest does not declare', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(
        mcpPluginSnapshot({
          '.app.json': PLUGIN_FILES['.app.json'],
        }),
      );

      assert.include(codesOf(report.diagnostics), 'undeclared_app_manifest_ignored');
      assert.deepStrictEqual(namesOf(report, 'apps'), []);
    });
  });

  it.effect('reads mcp.json in the portable layout and warns about .mcp.json', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(
        mcpPluginSnapshot({
          '.mcp.json': MCP_PLUGIN_FILES['mcp.json'],
        }),
      );

      assert.deepStrictEqual(namesOf(report, 'mcpServers'), ['images']);
      assert.include(codesOf(report.diagnostics), 'undeclared_mcp_manifest_ignored');
    });
  });

  it.effect('requires a portable mcp.json to be a regular file', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(
        snapshotOf(
          {
            ...SKILL_FILES,
            'plugin.json': MCP_PLUGIN_FILES['plugin.json'],
          },
          [{ path: 'mcp.json', type: 'directory' }],
        ),
      );

      assert.include(codesOf(report.diagnostics), 'plugin_mcp_path_not_file');
    });
  });

  it.effect('reads a portable apps binding that its manifest declares', () => {
    return Effect.gen(function* () {
      const bound = yield* checkSnapshot(pluginSnapshot());

      const broken = yield* checkSnapshot(
        portableWith({
          apps: './.app.json',
        }),
      );

      const unbound = yield* checkSnapshot(
        Effect.map(pluginSnapshot(), (snapshot) => {
          return withoutFile(snapshot, '.app.json');
        }),
      );

      assert.deepStrictEqual(namesOf(bound, 'apps'), ['asdk_app_example']);
      assert.include(codesOf(broken.diagnostics), 'plugin_apps_file_missing');
      assert.include(codesOf(unbound.diagnostics), 'plugin_apps_file_missing');
    });
  });
});
