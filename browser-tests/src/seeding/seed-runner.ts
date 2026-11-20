import { it } from '@effect/vitest';
import { Config, Effect, Schema } from 'effect';

import { SCENARIOS } from '#src/scenarios/scenario-catalogue.ts';
import { ScenarioNameSchema } from '#src/scenarios/scenario-names.ts';
import { SCENARIO_VARIABLE, SITE_ORIGIN_VARIABLE } from '#src/seeding/seed-environment.ts';
import { seededStudio } from '#src/seeding/seeded-studio.ts';

/**
 * How long a scenario may take to build.
 */
const SEEDING_LIMIT_MILLIS = 120_000;

/**
 * Reads the name of the scenario to build.
 */
const decodeScenarioName = Schema.decodeUnknownEffect(ScenarioNameSchema);

// The one case of a seeding run. The Site's test helpers load only under the Site's Vitest, which resolves the Site's
// aliases, components and assets, so the scenario is built here and reported like a test.
it.live(
  'seeds the scenario',
  () => {
    return Effect.gen(function* () {
      const siteOrigin = yield* Config.String(SITE_ORIGIN_VARIABLE);
      const name = yield* Config.String(SCENARIO_VARIABLE);
      const scenario = yield* decodeScenarioName(name);

      yield* SCENARIOS[scenario](seededStudio(siteOrigin));
    });
  },
  SEEDING_LIMIT_MILLIS,
);
