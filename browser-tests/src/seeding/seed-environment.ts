import type { ScenarioName } from '#src/scenarios/scenario-names.ts';

/**
 * Environment variable that carries the dev server's origin to the seeding run.
 */
export const SITE_ORIGIN_VARIABLE = 'BROWSER_TESTS_SITE_ORIGIN';

/**
 * Environment variable that names the scenario the seeding run builds.
 */
export const SCENARIO_VARIABLE = 'BROWSER_TESTS_SCENARIO';

/**
 * The environment a seeding run reads its task from, on top of the caller's.
 */
export const seedEnvironment = (siteOrigin: string, scenario: ScenarioName) => {
  return { [SCENARIO_VARIABLE]: scenario, [SITE_ORIGIN_VARIABLE]: siteOrigin };
};
