import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { lintProbe, type ProbeConfig, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * A `readonly string[]` constant that is only searched with `includes`: `unicorn/prefer-set-has` rewrites its
 * initialiser into a `new Set(…)` and leaves the declared array type, which the type check then rejects.
 */
const ANNOTATED_ARRAY: ProbeModule = {
  file: 'annotated-array.ts',
  source: "const NAMES: readonly string[] = ['a', 'b'];\n\nexport const isKnown = (name: string): boolean => NAMES.includes(name);\n",
};

/**
 * The unicorn plugin with the preset's categories and the given rule entries.
 */
const unicornConfig = (rules: ProbeConfig['rules']): ProbeConfig => {
  return {
    categories: HOUSE_PRESET.categories,
    plugins: ['unicorn'],
    rules,
  };
};

layer(NodeServices.layer)('the prefer-set-has entry of the preset, run through the Oxlint CLI with --fix', (it) => {
  it.effect('leaves a constant with an array type annotation as written', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(
        unicornConfig({
          'unicorn/prefer-set-has': HOUSE_PRESET.rules?.['unicorn/prefer-set-has'],
        }),
        [ANNOTATED_ARRAY],
        ['--fix'],
      );

      assert.deepStrictEqual(run.sources, [ANNOTATED_ARRAY.source]);
    });
  });

  it.effect('would rewrite it under the categories alone, so the module exercises the fixer', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(unicornConfig({}), [ANNOTATED_ARRAY], ['--fix']);

      assert.notDeepEqual(run.sources, [ANNOTATED_ARRAY.source]);
    });
  });
});
