import { NodeServices } from '@effect/platform-node';
import { executableOptions, installedChromium } from '@microeinhundert/test-kit/features/browsers/lib/installed-chromium.ts';
import { chromium, type Cookie, defineConfig, type PlaywrightTestConfig } from '@playwright/test';
import { Config, Effect, Function, Option } from 'effect';

import { BASELINE_FOLDER_VARIABLE, DEFAULT_SITE_ORIGIN, DEFAULT_SPEC_OUTPUT, REFERENCE_FOLDER_VARIABLE, REPORT_FILE, SITE_ORIGIN_VARIABLE, SPEC_OUTPUT_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { VIDEO_FRAME } from '#src/features/report/model/video-frame.ts';
import { SIGN_IN_COOKIE_NAME, SIGN_IN_COOKIE_VALUE } from '#src/features/site/model/sign-in-cookie.ts';

/**
 * Origin of the dev server the specs open, set by the CLI that starts the run. Without it (`playwright test --list`,
 * which opens nothing) the origin `serve` listens on by default.
 */
const SITE_ORIGIN = Config.String(SITE_ORIGIN_VARIABLE).pipe(Config.withDefault(DEFAULT_SITE_ORIGIN), Effect.runSync);

/**
 * Folder the run writes its report and artifacts to, set by the CLI that starts the run. Without it (a listing writes
 * nothing) the default results folder.
 */
const OUTPUT = Config.String(SPEC_OUTPUT_VARIABLE).pipe(Config.withDefault(DEFAULT_SPEC_OUTPUT), Effect.runSync);

/**
 * Folder of the screenshots a capture spec compares its pages with, set by `verify` only.
 */
const BASELINE_FOLDER = Config.String(BASELINE_FOLDER_VARIABLE).pipe(Config.option, Effect.runSync);

/**
 * Folder of the baseline a `capture` run keeps the matching screenshots of, which `toHaveScreenshot` compares with
 * exactly as under `verify`.
 */
const REFERENCE_FOLDER = Config.String(REFERENCE_FOLDER_VARIABLE).pipe(Config.option, Effect.runSync);

/**
 * The folder `toHaveScreenshot` compares with: the baseline of `verify`, or else the baseline `capture` keeps.
 */
const COMPARED_FOLDER = Option.orElse(BASELINE_FOLDER, Function.constant(REFERENCE_FOLDER));

/**
 * The options of where a run reads and writes the screenshots `toHaveScreenshot` compares with.
 */
type SnapshotOptions = Pick<PlaywrightTestConfig, 'snapshotPathTemplate' | 'updateSnapshots'>;

/**
 * Where `toHaveScreenshot` finds the screenshot it compares with: `<state>/<page>.<width>.png` in the baseline folder,
 * which a run never writes to, so a missing screenshot fails instead of becoming the reference. Without a baseline
 * folder Playwright's defaults stay, which no other spec reaches.
 */
const SNAPSHOTS = Option.match(COMPARED_FOLDER, {
  onNone: Function.constant({}),
  onSome: (folder): SnapshotOptions => {
    return {
      snapshotPathTemplate: `${folder}/{arg}{ext}`,
      updateSnapshots: 'none',
    };
  },
});

/**
 * The launch options of the browser the specs run in: Playwright's own launch, or the build `installedChromium` finds
 * installed where a cloud image ships an older one than the pinned Playwright wants.
 */
const LAUNCH_OPTIONS = await installedChromium(chromium.executablePath()).pipe(Effect.map(executableOptions), Effect.provide(NodeServices.layer), Effect.runPromise);

/**
 * The cookie of the dev server's mock sign-in, so every spec starts signed in as the local user.
 */
const SIGN_IN_COOKIE: Cookie = {
  domain: 'localhost',
  expires: -1,
  httpOnly: true,
  name: SIGN_IN_COOKIE_NAME,
  path: '/',
  sameSite: 'Lax',
  secure: false,
  value: SIGN_IN_COOKIE_VALUE,
};

/**
 * How the specs run: one at a time in a signed-in 1280×720 Chromium, each recorded from its first frame, with a
 * screenshot of a failure and a JSON report the CLI reads; `verify` adds the baseline its screenshots are compared
 * with.
 */
const PLAYWRIGHT_CONFIG = defineConfig({
  ...SNAPSHOTS,
  forbidOnly: true,
  outputDir: `${OUTPUT}/artifacts`,
  reporter: [
    [
      'json',
      {
        outputFile: `${OUTPUT}/${REPORT_FILE}`,
      },
    ],
  ],
  retries: 0,
  testDir: '.',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: SITE_ORIGIN,
    launchOptions: LAUNCH_OPTIONS,
    screenshot: 'only-on-failure',
    storageState: {
      cookies: [SIGN_IN_COOKIE],
      origins: [],
    },
    video: {
      mode: 'on',
      size: VIDEO_FRAME,
    },
    viewport: VIDEO_FRAME,
  },
  workers: 1,
});

export default PLAYWRIGHT_CONFIG;
