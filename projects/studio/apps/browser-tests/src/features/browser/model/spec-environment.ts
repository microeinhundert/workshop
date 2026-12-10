import { WITHHELD_SECRETS } from '#src/shared/model/withheld-secrets.ts';

/**
 * Environment variable that carries the dev server's origin to the Playwright and seeding runs.
 */
export const SITE_ORIGIN_VARIABLE = 'BROWSER_TESTS_SITE_ORIGIN';

/**
 * Environment variable that names the folder a Playwright run writes its report and artifacts to.
 */
export const SPEC_OUTPUT_VARIABLE = 'BROWSER_TESTS_SPEC_OUTPUT';

/**
 * The origin the Site's dev server listens on by default (`serve`), which a Playwright run that the CLI did not start,
 * such as `playwright test --list`, takes where `BROWSER_TESTS_SITE_ORIGIN` is not set.
 */
export const DEFAULT_SITE_ORIGIN = 'http://localhost:5173';

/**
 * The folder a Playwright run that the CLI did not start writes its report and artifacts to where
 * `BROWSER_TESTS_SPEC_OUTPUT` is not set: the CLI's default results folder, which a listing never writes to.
 */
export const DEFAULT_SPEC_OUTPUT = 'results';

/**
 * Environment variable that names the folder a capture spec writes its screenshots and measurements to.
 */
export const CAPTURE_FOLDER_VARIABLE = 'BROWSER_TESTS_CAPTURE_FOLDER';

/**
 * Environment variable that names the folder of the screenshots a capture spec compares its pages with instead of
 * writing them (`verify`), one folder per state.
 */
export const BASELINE_FOLDER_VARIABLE = 'BROWSER_TESTS_BASELINE_FOLDER';

/**
 * Environment variable that lists, comma-separated, the only pages and interactions of its state a capture spec records
 * (`verify --state <state>/<page>`); without it, the spec records every one.
 */
export const PAGES_VARIABLE = 'BROWSER_TESTS_PAGES';

/**
 * Environment variable that names the folder of the baseline a capture spec keeps the screenshots of that still match
 * (`capture`), one folder per state, in the layout of the baseline folder `verify` compares with.
 */
export const REFERENCE_FOLDER_VARIABLE = 'BROWSER_TESTS_REFERENCE_FOLDER';

/**
 * Environment variable of Playwright that names the folder it finds its browsers and its ffmpeg build in.
 */
export const BROWSERS_PATH_VARIABLE = 'PLAYWRIGHT_BROWSERS_PATH';

/**
 * Environment variable that names the folder the synthesized browsers folder is built in, in place of the package's
 * `node_modules/.cache/browser-tests/browsers`.
 */
export const BROWSERS_FOLDER_VARIABLE = 'BROWSER_TESTS_BROWSERS_FOLDER';

/**
 * Name of the JSON report inside the output folder.
 */
export const REPORT_FILE = 'report.json';

/**
 * The environment a Playwright run reads its task from, on top of the caller's without its secrets, with the run's
 * own variables.
 */
export const specEnvironment = (siteOrigin: string, output: string, variables: { readonly [key: string]: string }) => {
  return {
    ...WITHHELD_SECRETS,
    ...variables,
    [SITE_ORIGIN_VARIABLE]: siteOrigin,
    [SPEC_OUTPUT_VARIABLE]: output,
  };
};
