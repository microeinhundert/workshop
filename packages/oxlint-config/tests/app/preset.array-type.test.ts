import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { lintProbe, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * An array type written through its wrapper, which `house/readonly-types` reports and rewrites as `readonly T[]`.
 */
const WRAPPED_ARRAY: ProbeModule = {
  file: 'wrapped-array.ts',
  source: 'export const names: ReadonlyArray<string> = [];\n',
};

/**
 * What `typescript/array-type` reports.
 */
const ARRAY_TYPE = /array-type/u;

layer(NodeServices.layer)('the array-type entry of the preset, run through the Oxlint CLI', (it) => {
  it.effect('leaves an array type written through its wrapper to house/readonly-types, so one mistake yields one report', () => {
    return Effect.gen(function* () {
      const { output } = yield* lintProbe(
        {
          categories: HOUSE_PRESET.categories,
          plugins: ['typescript'],
          rules: {
            'typescript/array-type': HOUSE_PRESET.rules?.['typescript/array-type'],
          },
        },
        [WRAPPED_ARRAY],
        [],
      );

      assert.notMatch(output, ARRAY_TYPE);
    });
  });
});
