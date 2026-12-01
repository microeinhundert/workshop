import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { STUDIO_LINT } from '#src/app/studio-lint.ts';
import { lintProbe, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * A map whose keys are in an order that carries meaning, marked as such in its documentation, beside a plain object out
 * of order.
 */
const ORDERED_MAP: ProbeModule = {
  file: 'roles.ts',
  source: "/**\n * The roles, highest first. Key order matters.\n */\nexport const ROLES = {\n  owner: 3,\n  admin: 2,\n  member: 1,\n};\n\n/**\n * The limits.\n */\nexport const LIMITS = {\n  zeta: 1,\n  alpha: 2,\n};\n",
};

/**
 * The module as the fix should leave it: the marked map as written, the plain object sorted.
 */
const FIXED_MAP = "/**\n * The roles, highest first. Key order matters.\n */\nexport const ROLES = {\n  owner: 3,\n  admin: 2,\n  member: 1,\n};\n\n/**\n * The limits.\n */\nexport const LIMITS = {\n  alpha: 2,\n  zeta: 1,\n};\n";

layer(NodeServices.layer)('the sort-objects entry of the preset, run through the Oxlint CLI with --fix', (it) => {
  it.effect('keeps the keys of an object whose documentation says its key order matters, and sorts every other object', () => {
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
            'perfectionist/sort-objects': STUDIO_LINT.rules?.['perfectionist/sort-objects'],
          },
          settings: STUDIO_LINT.settings,
        },
        [ORDERED_MAP],
        ['--fix'],
      );

      assert.deepStrictEqual(run.sources, [FIXED_MAP]);
    });
  });
});
