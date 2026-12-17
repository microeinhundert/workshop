import { Schema } from 'effect';

import { BrowserTestsOptionsSchema } from '#src/features/config/model/browser-tests-options.ts';
import { WITHHELD_SECRETS } from '#src/shared/model/withheld-secrets.ts';

/**
 * The environment variable that carries the options of a case's spec run to the Playwright run it starts, as JSON.
 */
export const CASE_RUN_VARIABLE = 'BROWSER_TESTS_CASE';

/**
 * The environment variable Playwright's JSON reporter writes its report to.
 */
const JSON_REPORT_VARIABLE = 'PLAYWRIGHT_JSON_OUTPUT_FILE';

/**
 * Name of the JSON report inside a spec run's output folder.
 */
export const REPORT_FILE = 'report.json';

/**
 * The one viewport width a case runs at: a desktop window, as a reviewer opens the page.
 */
export const CASE_VIEWPORT = 1280;

/**
 * The options of a case's spec run as the JSON of {@link CASE_RUN_VARIABLE}.
 */
export const encodeCaseOptions = Schema.encodeEffect(Schema.fromJsonString(BrowserTestsOptionsSchema));

/**
 * The options of a case's spec run read back from the JSON of {@link CASE_RUN_VARIABLE}.
 */
export const decodeCaseOptions = Schema.decodeEffect(Schema.fromJsonString(BrowserTestsOptionsSchema));

/**
 * The environment of a Playwright run of a case's spec, on top of the caller's: the options as JSON, the file its
 * JSON report goes to, and none of the CLI's own secrets, since the spec and the start command run the pull request's
 * code and Claude's specs.
 */
export const specRunEnvironment = (optionsJson: string, report: string) => {
  return {
    ...WITHHELD_SECRETS,
    [CASE_RUN_VARIABLE]: optionsJson,
    [JSON_REPORT_VARIABLE]: report,
  };
};
