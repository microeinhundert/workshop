import { type Cookie, defineConfig } from '@playwright/test';
import { Config, Effect } from 'effect';

import { REPORT_FILE, SITE_ORIGIN_VARIABLE, SPEC_OUTPUT_VARIABLE } from '#src/browser/spec-environment.ts';
import { SIGN_IN_COOKIE_NAME, SIGN_IN_COOKIE_VALUE } from '#src/site/sign-in-cookie.ts';
import { VIDEO_FRAME } from '#src/video/video-frame.ts';

/**
 * Origin of the dev server the specs open, set by the CLI that starts the run.
 */
const SITE_ORIGIN = Effect.runSync(Config.String(SITE_ORIGIN_VARIABLE));

/**
 * Folder the run writes its report and artifacts to, set by the CLI that starts the run.
 */
const OUTPUT = Effect.runSync(Config.String(SPEC_OUTPUT_VARIABLE));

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
 * screenshot of a failure and a JSON report the CLI reads.
 */
const PLAYWRIGHT_CONFIG = defineConfig({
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
  testDir: '../..',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: SITE_ORIGIN,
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
