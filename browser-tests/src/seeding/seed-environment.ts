/**
 * Environment variable that carries the dev server's origin to the seeding run.
 */
export const SITE_ORIGIN_VARIABLE = 'BROWSER_TESTS_SITE_ORIGIN';

/**
 * Environment variable that carries the stand-in's origin to the seeding run, whose builders script the fake BFL.
 */
export const SEED_STAND_IN_ORIGIN_VARIABLE = 'BROWSER_TESTS_STAND_IN_ORIGIN';

/**
 * Environment variable that carries the scenario to build, as JSON.
 */
export const SCENARIO_VARIABLE = 'BROWSER_TESTS_SCENARIO';

/**
 * Where a seeding run builds its scenario: the dev server it writes through and the stand-in it scripts.
 */
export interface SeedTarget {
  readonly siteOrigin: string;
  readonly standInOrigin: string;
}

/**
 * The environment a seeding run reads its task from, on top of the caller's.
 */
export const seedEnvironment = ({ siteOrigin, standInOrigin }: SeedTarget, scenarioJson: string) => {
  return { [SCENARIO_VARIABLE]: scenarioJson, [SEED_STAND_IN_ORIGIN_VARIABLE]: standInOrigin, [SITE_ORIGIN_VARIABLE]: siteOrigin };
};
