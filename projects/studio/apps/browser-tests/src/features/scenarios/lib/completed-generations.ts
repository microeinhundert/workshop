import { Effect, Schedule } from 'effect';

import type { ScenarioStudio } from '#src/features/scenarios/model/scenario-studio.ts';

/**
 * A connected key and the given number of completed generations: each a draft with a scene and a person, submitted
 * to a BFL that succeeds and polled until its result is stored.
 */
export const completedGenerations = Effect.fnUntraced(function* (studio: ScenarioStudio, count: number) {
  yield* studio.selectBflBehaviour('success');
  yield* Effect.repeat(Effect.orDie(studio.completed), Schedule.recurs(count - 1));
});
