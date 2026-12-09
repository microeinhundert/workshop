import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { lintProbe, type ProbeConfig, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * A helper that registers its cases with `it.each` outside any `describe`, its `it` imported from `@effect/vitest`:
 * `vitest/consistent-test-it` by default rewrites it into `test.each`, a name the module does not import, so the type
 * check fails after `lint --fix` (#1596).
 */
const EACH_OUTSIDE_DESCRIBE: ProbeModule = {
  file: 'each-outside-describe.test.ts',
  source: `import { it } from '@effect/vitest';

    export const printsEach = (rows: readonly string[]) => {
      it.each(rows)('prints %s', (row) => {
        void row;
      });
    };
  `,
};

/**
 * The vitest plugin with the preset's categories, its entry that keeps a module's imports from `@effect/vitest`, and the
 * given rule entries.
 */
const vitestConfig = (rules: ProbeConfig['rules']): ProbeConfig => {
  return {
    categories: HOUSE_PRESET.categories,
    plugins: ['vitest'],
    rules: {
      'vitest/no-importing-vitest-globals': HOUSE_PRESET.rules?.['vitest/no-importing-vitest-globals'],
      ...rules,
    },
  };
};

layer(NodeServices.layer)('the consistent-test-it entry of the preset, run through the Oxlint CLI with --fix', (it) => {
  it.effect('leaves an it.each outside a describe as written', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(
        vitestConfig({
          'vitest/consistent-test-it': HOUSE_PRESET.rules?.['vitest/consistent-test-it'],
        }),
        [EACH_OUTSIDE_DESCRIBE],
        ['--fix'],
      );

      assert.deepStrictEqual(run.sources, [EACH_OUTSIDE_DESCRIBE.source]);
    });
  });

  it.effect('would rewrite it under the categories alone, so the module exercises the fixer', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(vitestConfig({}), [EACH_OUTSIDE_DESCRIBE], ['--fix']);

      assert.notDeepEqual(run.sources, [EACH_OUTSIDE_DESCRIBE.source]);
    });
  });
});
