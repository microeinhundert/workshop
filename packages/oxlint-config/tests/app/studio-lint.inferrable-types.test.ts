import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { STUDIO_LINT } from '#src/app/studio-lint.ts';
import { lintProbe, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * The probe modules: an annotated default of a parameter and of a variable.
 */
const PROBES: readonly ProbeModule[] = [
  {
    file: 'parameter.ts',
    source: 'export const read = (unreadable: number = 0) => unreadable;\n',
  },
  {
    file: 'variable.ts',
    source: 'export const unreadable: number = 0;\n',
  },
];

layer(NodeServices.layer)('the inferrable types entry of the preset, run through the Oxlint CLI', (it) => {
  it.effect('allows an annotated default of a parameter, which an Effect.fn generator needs, and reports a variable', () => {
    return Effect.gen(function* () {
      const { output } = yield* lintProbe(
        {
          rules: {
            'typescript/no-inferrable-types': STUDIO_LINT.rules?.['typescript/no-inferrable-types'],
          },
        },
        PROBES,
        [],
      );

      const flagged = Array.filter(PROBES, ({ file }) => {
        return pipe(output, String.includes(file));
      });

      assert.deepStrictEqual(
        Array.map(flagged, ({ file }) => {
          return file;
        }),
        ['variable.ts'],
      );
      assert.match(output, /no-inferrable-types/u);
    });
  });
});
