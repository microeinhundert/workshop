import { it } from '@effect/vitest';
import { Config, Effect, Schema } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { buildScenario } from '#src/scenarios/scenario-builders.ts';
import { ScenarioJsonSchema } from '#src/scenarios/scenario.ts';
import { SCENARIO_VARIABLE, SEED_STAND_IN_ORIGIN_VARIABLE, SITE_ORIGIN_VARIABLE } from '#src/seeding/seed-environment.ts';
import { seededStudio } from '#src/seeding/seeded-studio.ts';

/**
 * How long a scenario may take to build.
 */
const SEEDING_LIMIT_MILLIS = 120_000;

/**
 * Reads the scenario to build.
 */
const decodeScenario = Schema.decodeEffect(ScenarioJsonSchema);

/**
 * Gives the builders the HTTP client they script the fake BFL with.
 */
const withHttpClient = Effect.provide(FetchHttpClient.layer);

// The one case of a seeding run. The Site's test helpers load only under the Site's Vitest, which resolves the Site's
// aliases, components and assets, so the scenario is built here and reported like a test.
it.live(
  'seeds the scenario',
  () => {
    return Effect.gen(function* () {
      const siteOrigin = yield* Config.String(SITE_ORIGIN_VARIABLE);
      const standInOrigin = yield* Config.String(SEED_STAND_IN_ORIGIN_VARIABLE);
      const scenarioJson = yield* Config.String(SCENARIO_VARIABLE);
      const scenario = yield* decodeScenario(scenarioJson);

      yield* buildScenario(seededStudio({ siteOrigin, standInOrigin }), scenario);
    }).pipe(withHttpClient);
  },
  SEEDING_LIMIT_MILLIS,
);
