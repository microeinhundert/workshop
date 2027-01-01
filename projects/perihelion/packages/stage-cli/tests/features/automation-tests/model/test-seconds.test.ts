import { assert, describe, it } from '@effect/vitest';

import { secondsOf } from '#src/features/automation-tests/model/automation-report.ts';
import { partsWorth } from '#src/features/automation-tests/model/test-seconds.ts';

describe('The seconds of the Automation tests', () => {
  it('are those of the tests that passed and say how long they took', () => {
    const seconds = secondsOf({
      failed: 1,
      inProcess: 0,
      notRun: 0,
      succeeded: 2,
      succeededWithWarnings: 0,
      tests: [
        {
          duration: 2.5,
          entries: [],
          fullTestPath: 'Perihelion.Desk.holds',
          state: 'Success',
        },
        {
          entries: [],
          fullTestPath: 'Perihelion.Desk.lets go',
          state: 'Success',
        },
        {
          duration: 0.1,
          entries: [],
          fullTestPath: 'Perihelion.Score.loops',
          state: 'Fail',
        },
      ],
    });

    assert.deepStrictEqual(seconds, {
      'Perihelion.Desk.holds': 2.5,
    });
  });

  it.each([
    {
      parts: 1,
      prefixes: ['Perihelion.Desk'],
      tests: 'tests of a few seconds',
    },
    {
      parts: 3,
      prefixes: ['perihelion.show'],
      tests: 'tests of a minute and a half, in whatever case they are named',
    },
    {
      parts: 3,
      prefixes: ['Perihelion.Show', 'Perihelion.Show.plays'],
      tests: 'tests that two prefixes name, each once',
    },
    {
      parts: 2,
      prefixes: ['Perihelion.A', 'Perihelion.B', 'Perihelion.C', 'Perihelion.E', 'Perihelion.F', 'Perihelion.G', 'Perihelion.H', 'Perihelion.I', 'Perihelion.J'],
      tests: 'nine Specs that nothing is known of',
    },
  ])('are worth $parts engines for $tests', ({ parts, prefixes }) => {
    const known = {
      'Perihelion.Desk.holds': 4,
      'Perihelion.Show.plays': 90,
    };

    assert.strictEqual(partsWorth(known, prefixes), parts);
  });
});
