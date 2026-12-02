import { WITHHELD_SECRETS } from '#src/shared/model/withheld-secrets.ts';

/**
 * Environment variable that carries the stand-in's origin from the CLI to the Site overlay configuration and to the
 * seeding run, whose builders script the fake BFL.
 */
export const STAND_IN_ORIGIN_VARIABLE = 'BROWSER_TESTS_STAND_IN_ORIGIN';

/**
 * Environment variable that carries the folder the dev server keeps its optimized dependencies in (Vite's `cacheDir`)
 * from the CLI to the Site overlay configuration.
 */
export const CACHE_FOLDER_VARIABLE = 'BROWSER_TESTS_CACHE_FOLDER';

/**
 * Credential encryption key of the browser-testing dev server: a fixed test value that only ever seals fake keys in
 * local storage.
 */
const TEST_ENCRYPTION_KEY = '00112233445566778899aabbccddeeff';

/**
 * The user agent the dev server identifies itself to Wikimedia with, which the fake Commons accepts: it turns the Commons
 * provider of the Snapshot Finder on.
 */
const TEST_WIKIMEDIA_USER_AGENT = 'StudioBrowserTests/1.0 (stand-in)';

/**
 * Migration token of the dev server, which the runner sends to migrate the Site's fresh database.
 */
export const TEST_MIGRATION_TOKEN = 'browser-tests-migration-token';

/**
 * The instant the Site's clock starts at in a dev server with the fixed clock: the day the committed screenshots
 * show, so the dates the seed stamps read the same whatever day a run captures or verifies them.
 */
export const FIXED_CLOCK_START = '2026-11-28T12:00:00.000Z';

/**
 * What the Site's environment under browser testing depends on: the stand-in's origin, whether the Effect UI DevTools
 * run, whether the Site's clock starts at {@link FIXED_CLOCK_START}, the folder the dev server keeps its local R2
 * bucket and D1 database in and the one it keeps its optimized dependencies in.
 */
export interface SiteEnvironmentOptions {
  readonly cacheFolder: string;
  readonly devTools: boolean;
  readonly fixedClock: boolean;
  readonly standInOrigin: string;
  readonly stateFolder: string;
}

/**
 * The environment the Site's dev server runs with under browser testing, on top of the caller's without its secrets
 * (`WITHHELD_SECRETS`): the stand-in's origin for the overlay, the test encryption key, the switch that hands process
 * variables to the Worker, and the Effect UI DevTools as `devTools` says: on for a person who uses the Site (`serve`),
 * off for every run that measures it, so their overlay stays out of the screenshots, the axe results and the bundle
 * budgets. With `fixedClock`, as every run that measures the Site has, `STUDIO_CLOCK_START` sets the Site's clock to
 * {@link FIXED_CLOCK_START} when the dev server starts, from where it advances in real time across Worker reloads;
 * without it, as for `serve`, the Site keeps the real clock, whatever the caller's environment says.
 * `STUDIO_STATE_FOLDER` names the folder the Site's local storage is kept in (`persistState` of its Cloudflare plugin),
 * so two dev servers at once each open a database of their own; {@link CACHE_FOLDER_VARIABLE} names the folder Vite keeps
 * its optimized dependencies in, so a dev server that re-optimizes them never deletes the files another one loads. It
 * never carries `VITEST`: the Site's configuration leaves the Worker out when Vitest loads it, and a suite of this
 * package that starts the dev server would otherwise pass its own on.
 */
export const siteEnvironment = ({ cacheFolder, devTools, fixedClock, standInOrigin, stateFolder }: SiteEnvironmentOptions) => {
  return {
    ...WITHHELD_SECRETS,
    [CACHE_FOLDER_VARIABLE]: cacheFolder,
    CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
    CREDENTIAL_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
    MIGRATION_TOKEN: TEST_MIGRATION_TOKEN,
    [STAND_IN_ORIGIN_VARIABLE]: standInOrigin,
    STUDIO_CLOCK_START: fixedClock ? FIXED_CLOCK_START : undefined,
    STUDIO_DEVTOOLS: devTools ? 'true' : 'false',
    STUDIO_STATE_FOLDER: stateFolder,
    VITEST: undefined,
    WIKIMEDIA_USER_AGENT: TEST_WIKIMEDIA_USER_AGENT,
  };
};
