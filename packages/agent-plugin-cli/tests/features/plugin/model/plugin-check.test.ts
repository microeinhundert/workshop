import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, String } from 'effect';

import { PLATFORMS } from '#src/app/platforms.ts';
import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import { checkPlugin } from '#src/features/plugin/model/plugin-check.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { codesOf, namesOf } from '#tests/helpers/check-snapshot.ts';
import { PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { claudePluginSnapshot, mcpPluginSnapshot, pluginSnapshot, snapshotOf, withoutFile } from '#tests/helpers/plugin-snapshot.ts';

/**
 * Checks a plugin for the public directory, with no catalog.
 */
const SUBMISSION: CheckOptions = {
  catalog: Option.none(),
  platform: Option.none(),
  target: 'submission',
};

/**
 * Checks a plugin as a local package, with no catalog.
 */
const PACKAGE: CheckOptions = {
  catalog: Option.none(),
  platform: Option.none(),
  target: 'package',
};

/**
 * Checks a plugin as a ChatGPT plugin whatever it holds, with no catalog.
 */
const AS_CHATGPT: CheckOptions = {
  ...PACKAGE,
  platform: Option.some('chatgpt'),
};

/**
 * Checks a plugin as a Claude Code plugin whatever it holds, with no catalog.
 */
const AS_CLAUDE: CheckOptions = {
  ...PACKAGE,
  platform: Option.some('claude'),
};

/**
 * A snapshot without the skills folder and what lies in it.
 */
const withoutSkills = (snapshot: PluginSnapshot): PluginSnapshot => {
  return {
    entries: Array.filter(snapshot.entries, (entry) => {
      return !String.startsWith(entry.path, 'skills');
    }),
  };
};

describe('checkPlugin', () => {
  it.effect('passes the bound plugin fixture without a diagnostic', () => {
    return Effect.gen(function* () {
      const snapshot = yield* pluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.deepStrictEqual(report.diagnostics, []);
      assert.deepStrictEqual(namesOf(report, 'apps'), ['asdk_app_example']);
      assert.deepStrictEqual(namesOf(report, 'skills'), ['example']);
      assert.deepStrictEqual(report.name, Option.some('example'));
      assert.deepStrictEqual(report.version, Option.some('1.0.0'));
    });
  });

  it.effect('passes the portable MCP plugin fixture without a diagnostic', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.deepStrictEqual(report.diagnostics, []);
      assert.deepStrictEqual(namesOf(report, 'mcpServers'), ['images']);
      assert.deepStrictEqual(namesOf(report, 'apps'), []);
    });
  });

  it.effect('requires a manifest', () => {
    return Effect.gen(function* () {
      const full = yield* mcpPluginSnapshot();
      const report = checkPlugin(withoutFile(full, 'plugin.json'), PLATFORMS, AS_CHATGPT);

      assert.isTrue(Array.isReadonlyArrayNonEmpty(report.diagnostics));
      assert.deepStrictEqual(report.name, Option.none());
    });
  });

  it.effect('reports the archive problems of a plugin whose manifest is missing', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({}, [{ path: 'assets/link', type: 'symlink' }]);
      const report = checkPlugin(snapshot, PLATFORMS, AS_CHATGPT);

      assert.include(codesOf(report.diagnostics), 'plugin_manifest_missing');
      assert.include(codesOf(report.diagnostics), 'package_symlink_refused');
    });
  });

  it.effect('reports archive problems beside those of a readable manifest', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot({
        'assets/bad\\name.md': 'x',
      });

      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.deepStrictEqual(codesOf(report.diagnostics), ['package_path_has_backslash']);
      assert.deepStrictEqual(namesOf(report, 'mcpServers'), ['images']);
    });
  });

  it.effect('lets a package without a skill pass on an MCP server or an app', () => {
    return Effect.gen(function* () {
      const mcp = yield* mcpPluginSnapshot();
      const app = yield* pluginSnapshot();

      assert.deepStrictEqual(checkPlugin(withoutSkills(mcp), PLATFORMS, PACKAGE).diagnostics, []);
      assert.deepStrictEqual(checkPlugin(withoutSkills(app), PLATFORMS, PACKAGE).diagnostics, []);
    });
  });

  it.effect('requires a package to hold a skill, server or app', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'plugin.json': PLUGIN_FILES['plugin.json'],
      });

      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.include(codesOf(report.diagnostics), 'plugin_runtime_surface_missing');
    });
  });

  it.effect('requires a submission to hold a skill even with a server', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();
      const report = checkPlugin(withoutSkills(snapshot), PLATFORMS, SUBMISSION);

      assert.include(codesOf(report.diagnostics), 'plugin_runtime_surface_missing');
    });
  });

  it.effect('excludes the app binding from a submission', () => {
    return Effect.gen(function* () {
      const snapshot = yield* pluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, SUBMISSION);

      assert.include(codesOf(report.diagnostics), 'app_configuration_excluded');
    });
  });

  it.effect('requires authentication settings of a submitted remote server', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot({
        'mcp.json': {
          mcpServers: {
            images: {
              url: 'https://mcp.example.com',
            },
          },
        },
      });

      assert.include(codesOf(checkPlugin(snapshot, PLATFORMS, SUBMISSION).diagnostics), 'mcp_auth_incomplete');
      assert.notInclude(codesOf(checkPlugin(snapshot, PLATFORMS, PACKAGE).diagnostics), 'mcp_auth_incomplete');
    });
  });

  it.effect('passes the portable plugin as a submission', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, SUBMISSION);

      assert.deepStrictEqual(namesOf(report, 'skills'), ['example']);
      assert.deepStrictEqual(namesOf(report, 'mcpServers'), ['images']);
    });
  });

  it.effect('recognises a ChatGPT plugin by .codex-plugin/plugin.json alone', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        '.codex-plugin/plugin.json': PLUGIN_FILES['.codex-plugin/plugin.json'],
      });

      assert.deepStrictEqual(checkPlugin(snapshot, PLATFORMS, PACKAGE).platform, Option.some('chatgpt'));
    });
  });

  it.effect('recognises a ChatGPT plugin by plugin.json with its .app.json', () => {
    return Effect.gen(function* () {
      const snapshot = yield* pluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.deepStrictEqual(report.platform, Option.some('chatgpt'));
      assert.deepStrictEqual(report.diagnostics, []);
    });
  });

  it.effect('recognises a Claude Code plugin by .claude-plugin/plugin.json and lists its components', () => {
    return Effect.gen(function* () {
      const snapshot = yield* claudePluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.deepStrictEqual(report.platform, Option.some('claude'));
      assert.deepStrictEqual(report.diagnostics, []);
      assert.deepStrictEqual(report.name, Option.some('example'));
      assert.deepStrictEqual(namesOf(report, 'skills'), ['example']);
      assert.deepStrictEqual(namesOf(report, 'commands'), ['hello']);
      assert.deepStrictEqual(namesOf(report, 'mcpServers'), ['images']);
      assert.deepStrictEqual(namesOf(report, 'apps'), []);
    });
  });

  it.effect('lets the platform option override what the folder holds', () => {
    return Effect.gen(function* () {
      const snapshot = yield* claudePluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, AS_CHATGPT);

      assert.deepStrictEqual(report.platform, Option.some('chatgpt'));
      assert.include(codesOf(report.diagnostics), 'plugin_manifest_missing');
    });
  });

  it.effect('checks a ChatGPT folder as Claude Code when the option says so', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();
      const report = checkPlugin(snapshot, PLATFORMS, AS_CLAUDE);

      assert.deepStrictEqual(report.platform, Option.some('claude'));
      assert.deepStrictEqual(report.name, Option.none());
      assert.isTrue(Array.isReadonlyArrayNonEmpty(report.diagnostics));
    });
  });

  it.effect('reports a folder that matches no platform without a platform', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'README.md': 'x',
      });

      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.deepStrictEqual(codesOf(report.diagnostics), ['plugin_platform_unknown']);
      assert.deepStrictEqual(report.platform, Option.none());
      assert.deepStrictEqual(report.components, []);
      assert.deepStrictEqual(report.name, Option.none());
    });
  });

  it.effect('refuses to guess when a folder holds the manifests of both platforms', () => {
    return Effect.gen(function* () {
      const snapshot = yield* claudePluginSnapshot({
        'plugin.json': PLUGIN_FILES['plugin.json'],
      });

      const report = checkPlugin(snapshot, PLATFORMS, PACKAGE);

      assert.deepStrictEqual(codesOf(report.diagnostics), ['plugin_platform_ambiguous']);
      assert.deepStrictEqual(report.platform, Option.none());
      assert.deepStrictEqual(checkPlugin(snapshot, PLATFORMS, AS_CLAUDE).platform, Option.some('claude'));
    });
  });

  it.effect('skips what ChatGPT does not package but packages the whole folder for Claude Code', () => {
    return Effect.gen(function* () {
      const chatgpt = yield* mcpPluginSnapshot({
        'README.md': 'x',
      });

      const claude = yield* claudePluginSnapshot({
        'README.md': 'x',
      });

      assert.include(codesOf(checkPlugin(chatgpt, PLATFORMS, PACKAGE).diagnostics), 'package_entry_ignored');
      assert.notInclude(codesOf(checkPlugin(claude, PLATFORMS, PACKAGE).diagnostics), 'package_entry_ignored');
    });
  });
});
