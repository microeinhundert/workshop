import { WITHHELD_SECRETS } from '#src/shared/model/withheld-secrets.ts';

/**
 * Environment variable that carries the stand-in's origin from the CLI to the Site overlay configuration and to the
 * seeding run, whose builders script the fake BFL.
 */
export const STAND_IN_ORIGIN_VARIABLE = 'BROWSER_TESTS_STAND_IN_ORIGIN';

/**
 * Credential encryption key of the browser-testing dev server: a fixed test value that only ever seals fake keys in
 * local storage.
 */
const TEST_ENCRYPTION_KEY = '00112233445566778899aabbccddeeff';

/**
 * Migration token of the dev server, which the runner sends to migrate the Site's fresh database.
 */
export const TEST_MIGRATION_TOKEN = 'browser-tests-migration-token';

/**
 * The environment the Site's dev server runs with under browser testing, on top of the caller's without its secrets
 * (`WITHHELD_SECRETS`): the stand-in's origin for the overlay, the test encryption key, the switch that hands process variables to the Worker, and
 * the Effect UI DevTools as `devTools` says: on for a person who uses the Site (`serve`), off for every run that
 * measures it, so their overlay stays out of the screenshots, the axe results and the bundle budgets. It
 * never carries `VITEST`: the Site's configuration leaves the Worker out when Vitest loads it, and a suite of this
 * package that starts the dev server would otherwise pass its own on.
 */
export const siteEnvironment = (standInOrigin: string, devTools: boolean) => {
  return {
    ...WITHHELD_SECRETS,
    CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
    CREDENTIAL_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
    MIGRATION_TOKEN: TEST_MIGRATION_TOKEN,
    [STAND_IN_ORIGIN_VARIABLE]: standInOrigin,
    STUDIO_DEVTOOLS: devTools ? 'true' : 'false',
    VITEST: undefined,
  };
};
