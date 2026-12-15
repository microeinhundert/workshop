import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { validatePlugins } from '#src/features/plugin/lib/plugin-validation.ts';
import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import { mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';

/**
 * Checks plugins as local packages, with no catalog.
 */
const PACKAGE: CheckOptions = {
  catalog: Option.none(),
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
        target: 'package',
      });

      assert.isTrue(
        Array.some(checked[0]?.report.diagnostics ?? [], (diagnostic) => {
          return diagnostic.severity === 'error';
        }),
      );
    });
  });
});
