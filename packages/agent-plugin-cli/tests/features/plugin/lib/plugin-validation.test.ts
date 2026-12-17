import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Option } from 'effect';

import { PLATFORMS } from '#src/app/platforms.ts';
import { type ValidateOptions, validatePlugins } from '#src/features/plugin/lib/plugin-validation.ts';
import { claudePluginFixture, mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';

/**
 * Checks plugins as local packages, with no catalog.
 */
const PACKAGE: ValidateOptions = {
  catalog: Option.none(),
  platform: Option.none(),
  platforms: PLATFORMS,
  target: 'package',
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('validatePlugins', (it) => {
  it.effect('reports every folder in the order given, each with its own findings', () => {
    return Effect.gen(function* () {
      const bound = yield* pluginFixture();

      const broken = yield* mcpPluginFixture({
        'mcp.json': '{invalid',
      });

      const checked = yield* validatePlugins([bound, broken], PACKAGE);

      assert.deepStrictEqual(
        Array.map(checked, (plugin) => {
          return plugin.folder;
        }),
        [bound, broken],
      );

      assert.deepStrictEqual(checked[0]?.report.diagnostics, []);
      assert.isTrue(Array.isReadonlyArrayNonEmpty(checked[1]?.report.diagnostics ?? []));
    });
  });

  it.effect('holds the catalog skill to its tool', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const checked = yield* validatePlugins([root], {
        catalog: Option.some({
          skill: 'example',
          tool: 'stage_catalog',
        }),
        platform: Option.none(),
        platforms: PLATFORMS,
        target: 'package',
      });

      assert.isTrue(
        Array.some(checked[0]?.report.diagnostics ?? [], (diagnostic) => {
          return diagnostic.severity === 'error';
        }),
      );
    });
  });

  it.effect('recognises the platform of each folder on its own', () => {
    return Effect.gen(function* () {
      const chatgpt = yield* pluginFixture();
      const claude = yield* claudePluginFixture();
      const checked = yield* validatePlugins([chatgpt, claude], PACKAGE);

      assert.deepStrictEqual(
        Array.map(checked, (plugin) => {
          return plugin.report.platform;
        }),
        [Option.some('chatgpt'), Option.some('claude')],
      );

      assert.deepStrictEqual(checked[1]?.report.diagnostics, []);
    });
  });

  it.effect('checks every folder as the platform the options name', () => {
    return Effect.gen(function* () {
      const claude = yield* claudePluginFixture();

      const checked = yield* validatePlugins([claude], {
        ...PACKAGE,
        platform: Option.some('chatgpt'),
      });

      assert.deepStrictEqual(checked[0]?.report.platform, Option.some('chatgpt'));
      assert.isTrue(
        Array.some(checked[0]?.report.diagnostics ?? [], (diagnostic) => {
          return diagnostic.code === 'plugin_manifest_missing';
        }),
      );
    });
  });

  it.effect('reports a folder that matches no platform instead of failing the run', () => {
    return Effect.gen(function* () {
      const empty = yield* temporaryDirectory({
        'README.md': 'x',
      });

      const checked = yield* validatePlugins([empty], PACKAGE);

      assert.deepStrictEqual(checked[0]?.report.platform, Option.none());
      assert.deepStrictEqual(
        Array.map(checked[0]?.report.diagnostics ?? [], (diagnostic) => {
          return diagnostic.code;
        }),
        ['plugin_platform_unknown'],
      );
    });
  });
});
