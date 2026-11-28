import { Config, Effect, Option } from 'effect';

import { BASELINE_FOLDER_VARIABLE, CAPTURE_FOLDER_VARIABLE, SPEC_OUTPUT_VARIABLE } from '#src/browser/spec-environment.ts';

/**
 * Folder the screenshots of the capture spec go to, set by the `capture` command.
 */
export const CAPTURE_FOLDER = Effect.runSync(Config.option(Config.String(CAPTURE_FOLDER_VARIABLE)));

/**
 * Whether the spec checks its pages against the baseline (`verify`, which sets the baseline folder for Playwright's
 * `toHaveScreenshot`) instead of writing their screenshots.
 */
export const VERIFYING = Option.isSome(Effect.runSync(Config.option(Config.String(BASELINE_FOLDER_VARIABLE))));

/**
 * Folder of the run's report and artifacts, where the measurement files go.
 */
export const OUTPUT = Effect.runSync(Config.String(SPEC_OUTPUT_VARIABLE));
