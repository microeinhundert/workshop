import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, String } from 'effect';

import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import { checkPlugin } from '#src/features/plugin/model/plugin-check.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { codesOf } from '#tests/helpers/check-snapshot.ts';
import { PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { mcpPluginSnapshot, pluginSnapshot, snapshotOf, withoutFile } from '#tests/helpers/plugin-snapshot.ts';

/**
 * Checks a plugin for the public directory, with no catalog.
 */
const SUBMISSION: CheckOptions = {
  catalog: Option.none(),
  target: 'submission',
};

/**
 * Checks a plugin as a local package, with no catalog.
 */
const PACKAGE: CheckOptions = {
  catalog: Option.none(),
  target: 'package',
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
      const report = checkPlugin(snapshot, PACKAGE);

      assert.deepStrictEqual(report.diagnostics, []);
      assert.deepStrictEqual(report.apps, ['asdk_app_example']);
      assert.deepStrictEqual(report.skills, ['example']);
      assert.deepStrictEqual(report.name, Option.some('example'));
      assert.deepStrictEqual(report.version, Option.some('1.0.0'));
    });
  });

  it.effect('passes the portable MCP plugin fixture without a diagnostic', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();
      const report = checkPlugin(snapshot, PACKAGE);

      assert.deepStrictEqual(report.diagnostics, []);
      assert.deepStrictEqual(report.mcpServers, ['images']);
      assert.deepStrictEqual(report.apps, []);
    });
  });

  it.effect('requires a manifest', () => {
    return Effect.gen(function* () {
      const full = yield* mcpPluginSnapshot();
      const report = checkPlugin(withoutFile(full, 'plugin.json'), PACKAGE);

      assert.isTrue(Array.isReadonlyArrayNonEmpty(report.diagnostics));
      assert.deepStrictEqual(report.name, Option.none());
    });
  });

  it.effect('reports the archive problems of a plugin whose manifest is missing', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({}, [{ path: 'link', type: 'symlink' }]);
      const report = checkPlugin(snapshot, PACKAGE);

      assert.include(codesOf(report.diagnostics), 'plugin_manifest_missing');
      assert.include(codesOf(report.diagnostics), 'archive_member_type_unsupported');
    });
  });

  it.effect('reports archive problems beside those of a readable manifest', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot({
        'bad\\name.md': 'x',
      });

      const report = checkPlugin(snapshot, PACKAGE);

      assert.deepStrictEqual(codesOf(report.diagnostics), ['archive_member_path_has_backslash']);
      assert.deepStrictEqual(report.mcpServers, ['images']);
    });
  });

  it.effect('lets a package without a skill pass on an MCP server or an app', () => {
    return Effect.gen(function* () {
      const mcp = yield* mcpPluginSnapshot();
      const app = yield* pluginSnapshot();

      assert.deepStrictEqual(checkPlugin(withoutSkills(mcp), PACKAGE).diagnostics, []);
      assert.deepStrictEqual(checkPlugin(withoutSkills(app), PACKAGE).diagnostics, []);
    });
  });

  it.effect('requires a package to hold a skill, server or app', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'plugin.json': PLUGIN_FILES['plugin.json'],
      });

      const report = checkPlugin(snapshot, PACKAGE);

      assert.include(codesOf(report.diagnostics), 'plugin_runtime_surface_missing');
    });
  });

  it.effect('requires a submission to hold a skill even with a server', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();
      const report = checkPlugin(withoutSkills(snapshot), SUBMISSION);

      assert.include(codesOf(report.diagnostics), 'plugin_runtime_surface_missing');
    });
  });

  it.effect('excludes the app binding from a submission', () => {
    return Effect.gen(function* () {
      const snapshot = yield* pluginSnapshot();
      const report = checkPlugin(snapshot, SUBMISSION);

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

      assert.include(codesOf(checkPlugin(snapshot, SUBMISSION).diagnostics), 'mcp_auth_incomplete');
      assert.notInclude(codesOf(checkPlugin(snapshot, PACKAGE).diagnostics), 'mcp_auth_incomplete');
    });
  });

  it.effect('passes the portable plugin as a submission', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();
      const report = checkPlugin(snapshot, SUBMISSION);

      assert.deepStrictEqual(report.skills, ['example']);
      assert.deepStrictEqual(report.mcpServers, ['images']);
    });
  });
});
