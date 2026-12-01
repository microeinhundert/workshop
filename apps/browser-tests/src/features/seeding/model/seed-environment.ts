import { SITE_ORIGIN_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { STAND_IN_ORIGIN_VARIABLE } from '#src/features/site/model/site-environment.ts';
import { WITHHELD_SECRETS } from '#src/shared/model/withheld-secrets.ts';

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
 * The environment a seeding run reads its task from, on top of the caller's without its secrets and without the switch
 * of a coverage run (`STUDIO_COVERAGE`): the seeding runs under the Site's Vitest configuration, which would measure
 * the Site's src/ against its thresholds when this package's own `npm run test:coverage` sets the switch.
 */
export const seedEnvironment = ({ siteOrigin, standInOrigin }: SeedTarget, scenarioJson: string) => {
  return {
    ...WITHHELD_SECRETS,
    [SCENARIO_VARIABLE]: scenarioJson,
    [SITE_ORIGIN_VARIABLE]: siteOrigin,
    [STAND_IN_ORIGIN_VARIABLE]: standInOrigin,
    STUDIO_COVERAGE: undefined,
  };
};
