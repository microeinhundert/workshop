import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array } from 'effect';

import { ReachesIncomplete } from '#src/features/comparison/model/comparison-failures.ts';
import { requireReachReport } from '#src/features/comparison/model/reach-findings.ts';

/**
 * The line of one comparison, as the engine writes it.
 */
const COMPARED_LINE = "[2026.12.22-15.52.12:118][ 46]LogPerihelionStage: Display: The lights' reaches at Floor, 6.42 s: of 18704 rays 18703 end where the stage's triangles have it, 1 graze an edge and 0 are apart.";

describe('requireReachReport', () => {
  it.each([
    {
      compared: 29,
      message: 'The run compared 29 of its 30 moments: its log holds no line ("The lights\' reaches at …") for the rest. The game ended early, or an answer never came back from the graphics card. Run it again.',
      name: 'a moment of the run left no line, which would pass for a whole comparison',
    },
    {
      compared: 31,
      message: 'The run compared 31 moments where it asks for 30: its log holds more lines ("The lights\' reaches at …") than the run has moments. Run it again.',
      name: 'the log holds more lines than the run has moments',
    },
  ])('fails with ReachesIncomplete where $name', ({ compared, message }) => {
    assertFailure(
      requireReachReport(Array.join(Array.replicate(COMPARED_LINE, compared), '\n')),
      ReachesIncomplete.make({
        message,
      }),
    );
  });

  it('reports a run that compared all of its 30 moments', () => {
    assertSuccess(requireReachReport(Array.join(Array.replicate(COMPARED_LINE, 30), '\n')), {
      moments: Array.replicate(
        {
          apart: 0,
          grazing: 1,
          moment: 'Floor, 6.42 s',
          rays: 18_704,
          same: 18_703,
        },
        30,
      ),
      rays: 561_120,
    });
  });
});
