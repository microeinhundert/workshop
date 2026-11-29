import { Effect, Function, Match } from 'effect';
import type { HttpClient } from 'effect/http';

import { completedGenerations } from '#src/features/scenarios/lib/completed-generations.ts';
import { failedGeneration } from '#src/features/scenarios/lib/failed-generation.ts';
import { groupInProgress } from '#src/features/scenarios/lib/group-in-progress.ts';
import type { ScenarioStudio } from '#src/features/scenarios/model/scenario-studio.ts';
import type { Scenario, ScenarioStep } from '#src/features/scenarios/model/scenario.ts';

/**
 * Runs the builder a scenario step names, with the step's parameters. Builders script the fake BFL over HTTP.
 */
const buildStep = (studio: ScenarioStudio, step: ScenarioStep): Effect.Effect<void, never, HttpClient.HttpClient> => {
  return Match.value(step).pipe(
    Match.discriminatorsExhaustive('builder')({
      'completed-generations': ({ count }) => {
        return completedGenerations(studio, count);
      },
      'connected-key': () => {
        return studio.connect;
      },
      'empty-library': Function.constant(Effect.void),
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
export const buildScenario = (studio: ScenarioStudio, scenario: Scenario) => {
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
