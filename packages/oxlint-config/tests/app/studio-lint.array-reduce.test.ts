import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { STUDIO_LINT } from '#src/app/studio-lint.ts';
import { lintProbe, type ProbeConfig, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * A fold written as `studio/prefer-pipe` asks: Effect's data-last `Array.reduce` as a step of a `pipe`.
 */
const PIPED_REDUCE: ProbeModule = {
  file: 'piped-reduce.ts',
  source: "import { Array, pipe } from 'effect';\n\nexport const longest = pipe(['a', 'bc'], Array.reduce(0, (most, word) => Math.max(most, word.length)));\n",
};

/**
 * The unicorn plugin with the preset's categories and the given rule entries.
 */
const unicornConfig = (rules: ProbeConfig['rules']): ProbeConfig => {
  return {
    categories: STUDIO_LINT.categories,
    plugins: ['unicorn'],
    rules,
  };
};

/**
 * What `unicorn/no-array-reduce` reports.
 */
const NO_ARRAY_REDUCE = /no-array-reduce/u;

layer(NodeServices.layer)('the no-array-reduce entry of the preset, run through the Oxlint CLI', (it) => {
  it.effect("accepts Effect's data-last Array.reduce in a pipe", () => {
    return Effect.gen(function* () {
      const { output } = yield* lintProbe(
        unicornConfig({
          'unicorn/no-array-reduce': STUDIO_LINT.rules?.['unicorn/no-array-reduce'],
        }),
        [PIPED_REDUCE],
        [],
      );

      assert.notMatch(output, NO_ARRAY_REDUCE);
    });
  });

  it.effect('would report it under the categories alone, so the module exercises the rule', () => {
    return Effect.gen(function* () {
      const { output } = yield* lintProbe(unicornConfig({}), [PIPED_REDUCE], []);

      assert.match(output, NO_ARRAY_REDUCE);
    });
  });
});
