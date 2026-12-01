import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { STUDIO_LINT } from '#src/app/studio-lint.ts';
import { lintProbe, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * An entry module whose header comment sits right above its first re-export, with the re-exports out of order.
 */
const UNSORTED_ENTRY: ProbeModule = {
  file: 'entry.ts',
  source: "/**\n * The entry.\n */\nexport { zeta } from './zeta.ts';\n\nexport { alpha } from './alpha.ts';\n",
};

/**
 * The entry as the fix should leave it: the header first, the re-exports sorted below it.
 */
const SORTED_ENTRY = "/**\n * The entry.\n */\nexport { alpha } from './alpha.ts';\n\nexport { zeta } from './zeta.ts';\n";

layer(NodeServices.layer)('the sort-exports entry of the preset, run through the Oxlint CLI with --fix', (it) => {
  it.effect("sorts an entry's re-exports and keeps its header comment at the top", () => {
    return Effect.gen(function* () {
      const run = yield* lintProbe(
        {
          jsPlugins: [
            {
              name: 'perfectionist',
              specifier: import.meta.resolve('eslint-plugin-perfectionist'),
            },
          ],
          rules: {
            'perfectionist/sort-exports': STUDIO_LINT.rules?.['perfectionist/sort-exports'],
          },
          settings: STUDIO_LINT.settings,
        },
        [UNSORTED_ENTRY],
        ['--fix'],
      );

      assert.deepStrictEqual(run.sources, [SORTED_ENTRY]);
    });
  });
});
