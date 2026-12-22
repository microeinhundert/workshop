import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array } from 'effect';

import { ReachesIncomplete } from '#src/features/comparison/model/comparison-failures.ts';
import { requireReachReport } from '#src/features/comparison/model/reach-findings.ts';
import { REACH_MOMENTS } from '#tests/helpers/reach-moments.ts';

/**
 * The line of one comparison, as the engine writes it.
 */
const comparedLine = (moment: string) => {
  return `[2026.12.22-15.52.12:118][ 46]LogPerihelionStage: Display: The lights' reaches at ${moment}: of 18704 rays 18703 end where the stage's triangles have it, 1 graze an edge and 0 are apart.`;
};

/**
 * The lines of a run that compared all of its moments.
 */
const COMPARED_LINES = Array.map(REACH_MOMENTS, comparedLine);

describe('requireReachReport', () => {
  it.each([
    {
      lines: Array.drop(COMPARED_LINES, 1),
      message: 'The run compared 29 moments where it asks for 30, not once each: its log holds no line ("The lights\' reaches at …") for Floor, 4.00 s. The game ended early, or an answer never came back from the graphics card. Run it again.',
      name: 'a moment of the run left no line, which would pass for a whole comparison',
    },
    {
      lines: [...COMPARED_LINES, comparedLine('Floor, 4.00 s')],
      message: 'The run compared 31 moments where it asks for 30, not once each: its log holds more than one line ("The lights\' reaches at …") for Floor, 4.00 s. Run it again.',
      name: 'the log holds a moment twice',
    },
    {
      lines: [...Array.drop(COMPARED_LINES, 1), comparedLine('Floor, 4.02 s')],
      message: 'The run compared 30 moments where it asks for 30, not once each: its log holds no line ("The lights\' reaches at …") for Floor, 4.00 s. The game ended early, or an answer never came back from the graphics card. Run it again.',
      name: 'the show stood at another moment than the run asked for',
    },
  ])('fails with ReachesIncomplete where $name', ({ lines, message }) => {
    assertFailure(
      requireReachReport(Array.join(lines, '\n')),
      ReachesIncomplete.make({
        message,
      }),
    );
  });

  it('reports a run that compared all of its 30 moments', () => {
    assertSuccess(requireReachReport(Array.join(COMPARED_LINES, '\n')), {
      moments: Array.map(REACH_MOMENTS, (moment) => {
        return {
          apart: 0,
          grazing: 1,
          moment,
          rays: 18_704,
          same: 18_703,
        };
      }),
      rays: 561_120,
    });
  });
});
