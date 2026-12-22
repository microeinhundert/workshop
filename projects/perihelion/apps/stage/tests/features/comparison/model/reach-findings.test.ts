import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Array } from 'effect';

import { ReachesIncomplete } from '#src/features/comparison/model/comparison-failures.ts';
import { requireReachReport } from '#src/features/comparison/model/reach-findings.ts';

/**
 * The line of one comparison, as the engine writes it.
 */
const COMPARED_LINE = "[2026.12.22-15.52.12:118][ 46]LogPerihelionStage: Display: The lights' reaches at Floor, 6.42 s: of 18704 rays 18703 end where the stage's triangles have it, 1 graze an edge and 0 are apart.";

describe('requireReachReport', () => {
  it('fails with ReachesIncomplete where a moment of the run left no line, which would pass for a whole comparison', () => {
    assertFailure(
      requireReachReport(Array.join(Array.replicate(COMPARED_LINE, 29), '\n')),
      ReachesIncomplete.make({
        message: 'The run compared 29 of its 30 moments: its log holds no line ("The lights\' reaches at …") for the rest. The game ended early, or an answer never came back from the graphics card. Run it again.',
      }),
    );
  });

  it('reports a run that compared all of its 30 moments', () => {
    assert.strictEqual(requireReachReport(Array.join(Array.replicate(COMPARED_LINE, 30), '\n'))._tag, 'Success');
  });
});
