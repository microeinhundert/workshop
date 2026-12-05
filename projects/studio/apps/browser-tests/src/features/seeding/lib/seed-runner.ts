import { it } from '@effect/vitest';
import { Config, Duration, Effect, Layer, Schema } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { SITE_ORIGIN_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { buildScenario } from '#src/features/scenarios/lib/scenario-builders.ts';
import { ScenarioJsonSchema } from '#src/features/scenarios/model/scenario.ts';
import { seededStudio } from '#src/features/seeding/lib/seeded-studio.ts';
import { SCENARIO_VARIABLE } from '#src/features/seeding/model/seed-environment.ts';
import { STAND_IN_ORIGIN_VARIABLE } from '#src/features/site/model/site-environment.ts';

/**
 * How long a scenario may take to build.
 */
const SEEDING_LIMIT = Duration.toMillis(Duration.minutes(2));

/**
 * Reads the scenario to build.
 */
const decodeScenario = Schema.decodeEffect(ScenarioJsonSchema);

/**
 * Gives the builders the HTTP client they script the fake BFL with.
 */
const withHttpClient = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
  const httpClient = yield* Layer.build(FetchHttpClient.layer);

  return yield* Effect.provideContext(effect, httpClient);
}, Effect.scoped);

// The one case of a seeding run. The Site's test helpers load only under the Site's Vitest, which resolves the Site's
// aliases, components and assets, so the scenario is built here and reported like a test.
it.live(
  'seeds the scenario',
  () => {
    return Effect.gen(function* () {
      const siteOrigin = yield* Config.String(SITE_ORIGIN_VARIABLE);
      const standInOrigin = yield* Config.String(STAND_IN_ORIGIN_VARIABLE);
      const scenarioJson = yield* Config.String(SCENARIO_VARIABLE);
      const scenario = yield* decodeScenario(scenarioJson);

      yield* buildScenario(
        seededStudio({
          siteOrigin,
          standInOrigin,
        }),
        scenario,
      );
    }).pipe(withHttpClient);
  },
  SEEDING_LIMIT,
);
