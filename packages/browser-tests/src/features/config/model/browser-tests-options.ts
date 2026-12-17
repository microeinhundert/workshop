import { Schema } from 'effect';

/**
 * A count above zero: a width in pixels, a number of seconds.
 */
export const PositiveIntSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The command that serves the pages before the tests run (`npm run dev`, `wrangler dev`), as Playwright's `webServer`
 * runs it: in `cwd`, relative to the configuration file, until `readyUrl` (the tested URL where it is left out)
 * answers, for at most `timeoutSeconds` (Playwright's 60 where it is left out). Outside CI a server already answering
 * there is used as it is.
 */
export const StartCommandSchema = Schema.Struct({
  command: Schema.String,
  cwd: Schema.optionalKey(Schema.String),
  readyUrl: Schema.optionalKey(Schema.String),
  timeoutSeconds: Schema.optionalKey(PositiveIntSchema),
});

/**
 * A start command, as `StartCommandSchema` decodes it.
 */
export type StartCommand = typeof StartCommandSchema.Type;

/**
 * What the axe check of a page runs: WCAG 2.2 AA, with axe's best practices where `bestPractices` is set, without the
 * `skippedRules`.
 */
export const AccessibilityOptionsSchema = Schema.Struct({
  bestPractices: Schema.optionalKey(Schema.Boolean),
  skippedRules: Schema.optionalKey(Schema.Array(Schema.String)),
});

/**
 * The options of the axe check, as `AccessibilityOptionsSchema` decodes them.
 */
export type AccessibilityOptions = typeof AccessibilityOptionsSchema.Type;

/**
 * Where the screenshots of the pages are compared: the `baselines` folder, relative to the configuration file, with a
 * share of `tolerance` (0 to 1, 0.005 where it is left out) of the pixels allowed to differ.
 */
export const ScreenshotOptionsSchema = Schema.Struct({
  baselines: Schema.String,
  tolerance: Schema.optionalKey(
    Schema.Finite.check(
      Schema.isBetween({
        maximum: 1,
        minimum: 0,
      }),
    ),
  ),
});

/**
 * The options of the screenshot comparison, as `ScreenshotOptionsSchema` decodes them.
 */
export type ScreenshotOptions = typeof ScreenshotOptionsSchema.Type;

/**
 * What a run of browser tests checks and where: the `url` every test's paths are relative to, the command that serves
 * it, the folder of the specs, the viewport widths, the headers of every request, the stored sign-in, the axe check
 * (`false` turns it off), the problems the page may report, the screenshot comparison and the folder of the results.
 * Every path is relative to the configuration file.
 */
export const BrowserTestsOptionsSchema = Schema.Struct({
  accessibility: Schema.optionalKey(Schema.Union([Schema.Literal(false), AccessibilityOptionsSchema])),
  headers: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  ignoredProblems: Schema.optionalKey(Schema.Array(Schema.String)),
  output: Schema.optionalKey(Schema.String),
  screenshots: Schema.optionalKey(ScreenshotOptionsSchema),
  specs: Schema.optionalKey(Schema.String),
  start: Schema.optionalKey(StartCommandSchema),
  storageState: Schema.optionalKey(Schema.String),
  url: Schema.String,
  viewports: Schema.optionalKey(Schema.NonEmptyArray(PositiveIntSchema)),
});

/**
 * The options of a run of browser tests, as `BrowserTestsOptionsSchema` decodes them.
 */
export type BrowserTestsOptions = typeof BrowserTestsOptionsSchema.Type;
