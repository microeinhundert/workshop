import { Effect } from 'effect';

import type { SeededStudio } from '#src/seeding/seeded-studio.ts';

/**
 * A signed-in user with a connected key and one completed generation: a draft with a scene and a person, submitted
 * and polled until its result is stored. A step the app refuses is a defect of the scenario.
 */
export const completedGeneration = (studio: SeededStudio) => {
  return studio.completed.pipe(Effect.orDie, Effect.asVoid);
};
