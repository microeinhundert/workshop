import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { comparisonLine, instructionsOf, medianOf } from '#tooling/instruction-count/instruction-counts.ts';

/**
 * The start of a callgrind output file, whose header holds the run's total.
 */
const CALLGRIND_HEADER = 'version: 1\ncreator: callgrind-3.22.0\npid: 4242\ncmd:  node dist/cli.mjs hook PreToolUse\npositions: line\nevents: Ir\nsummary: 716214833\n\nfl=(1) ???\n';

describe('Instruction counts', () => {
  it('reads the total of a run from the summary line of its callgrind output', () => {
    assert.deepStrictEqual(instructionsOf(CALLGRIND_HEADER), Option.some(716_214_833));
  });

  it('reads the totals line where the output has no summary', () => {
    assert.deepStrictEqual(instructionsOf('events: Ir\nfn=(1) main\n0 12\ntotals: 650000000\n'), Option.some(650_000_000));
  });

  it('reads no total from an output a run left unfinished', () => {
    assert.deepStrictEqual(instructionsOf('version: 1\nevents: Ir\n'), Option.none());
  });

  it('takes the middle count as the median, the larger middle one for an even number, none for no counts', () => {
    assert.deepStrictEqual(medianOf([3, 1, 2]), Option.some(2));
    assert.deepStrictEqual(medianOf([4, 1, 3, 2]), Option.some(3));
    assert.deepStrictEqual(medianOf([]), Option.none());
  });

  it('prints the medians of both builds, the change and every run', () => {
    const line = comparisonLine({
      after: [712_000_000, 712_100_000, 711_900_000],
      before: [716_200_000, 716_300_000, 716_100_000],
      payload: 'PreToolUse Bash',
    });

    assert.strictEqual(line, 'PreToolUse Bash: 716.2 M → 712.0 M (-0.59 %); before 716.2 M 716.3 M 716.1 M, after 712.0 M 712.1 M 711.9 M');
  });

  it('marks a growth with a plus sign', () => {
    const line = comparisonLine({
      after: [101_000_000],
      before: [100_000_000],
      payload: 'UserPromptSubmit',
    });

    assert.strictEqual(line, 'UserPromptSubmit: 100.0 M → 101.0 M (+1.00 %); before 100.0 M, after 101.0 M');
  });

  it('says so when a build has no measured run', () => {
    assert.strictEqual(
      comparisonLine({
        after: [],
        before: [1],
        payload: 'PostToolUse Edit',
      }),
      'PostToolUse Edit: no runs measured',
    );
  });
});
