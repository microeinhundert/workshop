import { WITHHELD_SECRETS } from '#src/tools/withheld-secrets.ts';

/**
 * Environment variable that carries the dev server's origin to the Playwright and seeding runs.
 */
export const SITE_ORIGIN_VARIABLE = 'BROWSER_TESTS_SITE_ORIGIN';

/**
 * Environment variable that names the folder a Playwright run writes its report and artifacts to.
 */
export const SPEC_OUTPUT_VARIABLE = 'BROWSER_TESTS_SPEC_OUTPUT';

/**
 * Name of the JSON report inside the output folder.
 */
export const REPORT_FILE = 'report.json';

/**
 * The environment a Playwright run reads its task from, on top of the caller's without its secrets.
 */
export const specEnvironment = (siteOrigin: string, output: string) => {
  return {
    ...WITHHELD_SECRETS,
    [SITE_ORIGIN_VARIABLE]: siteOrigin,
    [SPEC_OUTPUT_VARIABLE]: output,
  };
};
