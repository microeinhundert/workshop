import type { Effect } from 'effect';

import { completedGeneration } from '#src/scenarios/completed-generation.ts';
import type { ScenarioName } from '#src/scenarios/scenario-names.ts';
import type { SeededStudio } from '#src/seeding/seeded-studio.ts';

/**
 * A scenario builder: it brings an empty Site to one state through the app's own tools.
 */
type Scenario = (studio: SeededStudio) => Effect.Effect<void>;

/**
 * Every scenario a case can be seeded with, by name.
 */
export const SCENARIOS = {
  'completed-generation': completedGeneration,
} satisfies Record<ScenarioName, Scenario>;
