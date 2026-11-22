import { Effect, Function, Match } from 'effect';
import type { HttpClient } from 'effect/http';

import { completedGenerations } from '#src/scenarios/completed-generations.ts';
import { failedGeneration } from '#src/scenarios/failed-generation.ts';
import { groupInProgress } from '#src/scenarios/group-in-progress.ts';
import type { Scenario, ScenarioStep } from '#src/scenarios/scenario.ts';
import type { SeededStudio } from '#src/seeding/seeded-studio.ts';

/**
 * Runs the builder a scenario step names, with the step's parameters. Builders script the fake BFL over HTTP.
 */
const buildStep = (studio: SeededStudio, step: ScenarioStep): Effect.Effect<void, never, HttpClient.HttpClient> => {
  return Match.value(step).pipe(
    Match.discriminatorsExhaustive('builder')({
      'completed-generations': ({ count }) => {
        return completedGenerations(studio, count);
      },
      'connected-key': () => {
        return studio.connect;
      },
      'empty-gallery': Function.constant(Effect.void),
      'failed-generation': () => {
        return failedGeneration(studio);
      },
      'group-in-progress': ({ size }) => {
        return groupInProgress(studio, size);
      },
    }),
  );
};

/**
 * Builds a scenario on an empty Site: its steps in order, each through the app's own tools.
 */
export const buildScenario = (studio: SeededStudio, scenario: Scenario) => {
  return Effect.forEach(
    scenario,
    (step) => {
      return buildStep(studio, step);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};
