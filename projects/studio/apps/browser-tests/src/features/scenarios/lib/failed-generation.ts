import { Effect } from 'effect';

import type { ScenarioStudio } from '#src/features/scenarios/model/scenario-studio.ts';

/**
 * A connected key and one generation that a failing BFL accepted and then ended in an error, as the poll that reads
 * the error stores it.
 */
export const failedGeneration = Effect.fnUntraced(function* (studio: ScenarioStudio) {
  yield* studio.selectBflBehaviour('failed');
  const { ref } = yield* studio.submitted;

  yield* studio.tool('compose_poll', ref);
}, Effect.orDie);
