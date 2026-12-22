import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { lintProbe, type ProbeModule } from '#tests/helpers/oxlint-probe.ts';

/**
 * A point of a 3D scene, its coordinates by their usual names.
 */
const POINT: ProbeModule = {
  file: 'point.ts',
  source: 'export const heightOf = ({ x, y, z }: Point) => x + y + z;\n',
};

/**
 * A name of one letter that is no coordinate.
 */
const ABBREVIATION: ProbeModule = {
  file: 'abbreviation.ts',
  source: 'export const w = 1;\n',
};

/**
 * The report on a one-letter name.
 */
const ID_LENGTH = /id-length/u;

/**
 * The printed report of the preset's `id-length` entry on a module.
 */
const reportOn = Effect.fn('reportOn')(function* (module: ProbeModule) {
  const { output } = yield* lintProbe(
    {
      rules: {
        'eslint/id-length': HOUSE_PRESET.rules?.['eslint/id-length'],
      },
    },
    [module],
    [],
  );

  return output;
});

layer(NodeServices.layer)('the id-length entry of the preset, run through the Oxlint CLI', (it) => {
  it.effect('accepts the three coordinate names of a point', () => {
    return Effect.gen(function* () {
      const output = yield* reportOn(POINT);

      assert.notMatch(output, ID_LENGTH);
    });
  });

  it.effect('reports any other one-letter name', () => {
    return Effect.gen(function* () {
      const output = yield* reportOn(ABBREVIATION);

      assert.match(output, ID_LENGTH);
    });
  });
});
