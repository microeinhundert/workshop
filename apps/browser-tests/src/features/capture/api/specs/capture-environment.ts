import { Config, Effect, Option } from 'effect';

import { BASELINE_FOLDER_VARIABLE, CAPTURE_FOLDER_VARIABLE, REFERENCE_FOLDER_VARIABLE, SPEC_OUTPUT_VARIABLE } from '#src/features/browser/model/spec-environment.ts';

/**
 * Folder the screenshots of the capture spec go to, set by the `capture` command.
 */
export const CAPTURE_FOLDER = Config.String(CAPTURE_FOLDER_VARIABLE).pipe(Config.option, Effect.runSync);

/**
 * Folder of the baseline `verify` checks the pages against, which it sets for Playwright's `toHaveScreenshot` and for the
 * text recorded beside each screenshot.
 */
export const BASELINE_FOLDER = Config.String(BASELINE_FOLDER_VARIABLE).pipe(Config.option, Effect.runSync);

/**
 * Whether the spec checks its pages against the baseline (`verify`) instead of writing their screenshots.
 */
export const VERIFYING = Option.isSome(BASELINE_FOLDER);

/**
 * Folder of the baseline whose screenshots a `capture` keeps while they match, set by the `capture` command.
 */
export const REFERENCE_FOLDER = Config.String(REFERENCE_FOLDER_VARIABLE).pipe(Config.option, Effect.runSync);

/**
 * Folder of the run's report and artifacts, where the measurement files go.
 */
export const OUTPUT = Effect.runSync(Config.String(SPEC_OUTPUT_VARIABLE));
