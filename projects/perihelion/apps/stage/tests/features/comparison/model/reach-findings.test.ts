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
      message:
        'The run did not compare exactly its 30 moments, each once: its log holds 29 comparisons. Its log holds no line ("The lights\' reaches at …") for Floor, 4.00 s. The game ended early, or an answer never came back from the graphics card. Run it again.',
      name: 'a moment of the run left no line, which would pass for a whole comparison',
    },
    {
      lines: [...COMPARED_LINES, comparedLine('Floor, 4.00 s')],
      message: 'The run did not compare exactly its 30 moments, each once: its log holds 31 comparisons. Its log holds more than one line ("The lights\' reaches at …") for Floor, 4.00 s. Run it again.',
      name: 'the log holds a moment twice',
    },
    {
      lines: [...COMPARED_LINES, comparedLine('Floor, 4.02 s')],
      message: 'The run did not compare exactly its 30 moments, each once: its log holds 31 comparisons. Its log holds a line ("The lights\' reaches at …") for Floor, 4.02 s, which the run did not ask for. Run it again.',
      name: 'the log holds a moment the run did not ask for beside all of its own',
    },
    {
      lines: [...Array.drop(COMPARED_LINES, 1), comparedLine('Floor, 4.02 s')],
      message:
        'The run did not compare exactly its 30 moments, each once: its log holds 30 comparisons. Its log holds no line ("The lights\' reaches at …") for Floor, 4.00 s. Its log holds a line ("The lights\' reaches at …") for Floor, 4.02 s, which the run did not ask for. Run it again.',
      name: 'the show stood at another moment than the run asked for',
    },
    {
      lines: [...Array.drop(COMPARED_LINES, 1), comparedLine('Crane, 5.50 s')],
      message:
        'The run did not compare exactly its 30 moments, each once: its log holds 30 comparisons. Its log holds no line ("The lights\' reaches at …") for Floor, 4.00 s. Its log holds more than one line ("The lights\' reaches at …") for Crane, 5.50 s. Run it again.',
      name: 'one moment left no line and another left two',
    },
    {
      lines: Array.flatMap(Array.range(1, 10), () => {
        return Array.map(['Floor, 4.00 s', 'Crane, 4.00 s', 'Hall, 4.00 s'], comparedLine);
      }),
      message:
        'The run did not compare exactly its 30 moments, each once: its log holds 30 comparisons. Its log holds no line ("The lights\' reaches at …") for Crane, 5.50 s; Hall, 7.00 s; Floor, 8.50 s; Crane, 10.00 s; Hall, 11.50 s; Floor, 13.00 s; Crane, 14.50 s; Hall, 16.00 s; Floor, 17.50 s; Crane, 19.00 s; Hall, 20.50 s; Floor, 22.00 s; Crane, 23.50 s; Hall, 25.00 s; Floor, 26.50 s; Crane, 28.00 s; Hall, 29.50 s; Floor, 31.00 s; Crane, 32.50 s; Hall, 34.00 s; Floor, 35.50 s; Crane, 37.00 s; Hall, 38.50 s; Floor, 40.00 s; Crane, 41.50 s; Hall, 43.00 s; Floor, 44.50 s; Crane, 46.00 s; Hall, 47.50 s. Its log holds a line ("The lights\' reaches at …") for Crane, 4.00 s; Hall, 4.00 s, which the run did not ask for. Its log holds more than one line ("The lights\' reaches at …") for Floor, 4.00 s; Crane, 4.00 s; Hall, 4.00 s. Run it again.',
      name: 'the show stood still at its first moment for the whole run',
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
