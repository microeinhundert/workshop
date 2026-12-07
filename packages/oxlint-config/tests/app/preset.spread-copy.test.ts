import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { lintProbe, type ProbeConfig, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * A copy of a typed array with `slice()`: `unicorn/prefer-spread` rewrites it into `[...data]`, a `number[]`, which a
 * `BlobPart` or `File` constructor rejects, since the rule cannot tell a typed array from an array without types.
 */
const TYPED_ARRAY_COPY: ProbeModule = {
  file: 'typed-array-copy.ts',
  source: "export const copy = (data: Uint8Array): File => new File([data.slice()], 'a.bin');\n",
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

layer(NodeServices.layer)('the prefer-spread entry of the preset, run through the Oxlint CLI with --fix', (it) => {
  it.effect('leaves the copy of a typed array as written', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(
        unicornConfig({
          'unicorn/prefer-spread': HOUSE_PRESET.rules?.['unicorn/prefer-spread'],
        }),
        [TYPED_ARRAY_COPY],
        ['--fix'],
      );

      assert.deepStrictEqual(run.sources, [TYPED_ARRAY_COPY.source]);
    });
  });

  it.effect('would rewrite it under the categories alone, so the module exercises the fixer', () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(unicornConfig({}), [TYPED_ARRAY_COPY], ['--fix']);

      assert.notDeepEqual(run.sources, [TYPED_ARRAY_COPY.source]);
    });
  });
});
