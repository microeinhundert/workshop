import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkSnapshot, codesOf, namesOf } from '#tests/helpers/check-snapshot.ts';
import { codexPlugin, SKILL_FILES } from '#tests/helpers/content-fixture.ts';
import { MCP_PLUGIN_FILES, PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

describe('readContent (through checkPlugin)', () => {
  it.effect('reads a codex manifest that declares each content path', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(
        codexPlugin(
          {
            apps: './.app.json',
            mcpServers: './.mcp.json',
            skills: './skills',
          },
          {
            ...SKILL_FILES,
            '.app.json': PLUGIN_FILES['.app.json'],
            '.mcp.json': MCP_PLUGIN_FILES['mcp.json'],
          },
        ),
      );

      assert.deepStrictEqual(namesOf(report, 'skills'), ['example']);
      assert.deepStrictEqual(namesOf(report, 'apps'), ['asdk_app_example']);
      assert.deepStrictEqual(namesOf(report, 'mcpServers'), ['images']);
      assert.notInclude(codesOf(report.diagnostics), 'undeclared_mcp_manifest_ignored');
    });
  });

  it.effect('uses the root skills folder when the codex manifest declares none', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(codexPlugin({}, SKILL_FILES));

      assert.deepStrictEqual(namesOf(report, 'skills'), ['example']);
    });
  });

  it.effect('rejects a skills path of the wrong type, empty or unsupported', () => {
    return Effect.gen(function* () {
      const wrong = yield* checkSnapshot(
        codexPlugin(
          {
            skills: 5,
          },
          SKILL_FILES,
        ),
      );

      const empty = yield* checkSnapshot(
        codexPlugin(
          {
            skills: '  ',
          },
          SKILL_FILES,
        ),
      );

      const other = yield* checkSnapshot(
        codexPlugin(
          {
            skills: './elsewhere',
          },
          SKILL_FILES,
        ),
      );

      const outside = yield* checkSnapshot(
        codexPlugin(
          {
            skills: '../skills',
          },
          SKILL_FILES,
        ),
      );

      assert.include(codesOf(wrong.diagnostics), 'plugin_skills_path_wrong_type');
      assert.include(codesOf(empty.diagnostics), 'plugin_skills_path_empty');
      assert.include(codesOf(other.diagnostics), 'plugin_skills_path_unsupported');
      assert.include(codesOf(outside.diagnostics), 'plugin_skills_path_unsupported');
      assert.deepStrictEqual(namesOf(other, 'skills'), []);
    });
  });

  it.effect('requires a declared skills folder to exist as a folder', () => {
    return Effect.gen(function* () {
      const missing = yield* checkSnapshot(
        codexPlugin({
          skills: './skills',
        }),
      );

      const file = yield* checkSnapshot(
        codexPlugin(
          {
            skills: './skills',
          },
          {
            skills: 'x',
          },
        ),
      );

      assert.include(codesOf(missing.diagnostics), 'plugin_skills_directory_missing');
      assert.include(codesOf(file.diagnostics), 'plugin_skills_path_not_directory');
    });
  });

  it.effect('requires a placed skills entry to be a folder', () => {
    return Effect.gen(function* () {
      const report = yield* checkSnapshot(
        snapshotOf(
          {
            'plugin.json': PLUGIN_FILES['plugin.json'],
          },
          [{ path: 'skills', type: 'symlink' }],
        ),
      );

      assert.include(codesOf(report.diagnostics), 'plugin_skills_path_not_directory');
    });
  });

  it.effect('rejects an apps path of the wrong type, empty, unsupported, missing or no file', () => {
    return Effect.gen(function* () {
      const wrong = yield* checkSnapshot(
        codexPlugin(
          {
            apps: [],
          },
          SKILL_FILES,
        ),
      );

      const empty = yield* checkSnapshot(
        codexPlugin(
          {
            apps: '',
          },
          SKILL_FILES,
        ),
      );

      const other = yield* checkSnapshot(
        codexPlugin(
          {
            apps: './apps.json',
          },
          SKILL_FILES,
        ),
      );

      const missing = yield* checkSnapshot(
        codexPlugin(
          {
            apps: './.app.json',
          },
          SKILL_FILES,
        ),
      );

      const folder = yield* checkSnapshot(
        codexPlugin(
          {
            apps: './.app.json',
          },
          SKILL_FILES,
          [{ path: '.app.json', type: 'directory' }],
        ),
      );

      assert.include(codesOf(wrong.diagnostics), 'plugin_apps_path_wrong_type');
      assert.include(codesOf(empty.diagnostics), 'plugin_apps_path_empty');
      assert.include(codesOf(other.diagnostics), 'plugin_apps_path_unsupported');
      assert.include(codesOf(missing.diagnostics), 'plugin_apps_file_missing');
      assert.include(codesOf(folder.diagnostics), 'plugin_apps_path_not_file');
    });
  });

  it.effect('rejects a codex mcpServers path that is unsupported or missing', () => {
    return Effect.gen(function* () {
      const other = yield* checkSnapshot(
        codexPlugin(
          {
            mcpServers: './servers.json',
          },
          SKILL_FILES,
        ),
      );

      const missing = yield* checkSnapshot(
        codexPlugin(
          {
            mcpServers: './.mcp.json',
          },
          SKILL_FILES,
        ),
      );

      assert.include(codesOf(other.diagnostics), 'plugin_mcp_path_unsupported');
      assert.include(codesOf(missing.diagnostics), 'plugin_mcp_file_missing');
    });
  });
});
