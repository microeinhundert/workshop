import { NodeServices } from '@effect/platform-node';
import { installedChromium } from '@microeinhundert/test-kit/browsers';
import { chromium } from '@playwright/test';
import { Config, Effect } from 'effect';

import { browserTestsConfig } from '#src/features/config/model/browser-tests-config.ts';
import type { BrowserTestsOptions } from '#src/features/config/model/browser-tests-options.ts';

/**
 * `browserTestsConfig` for the machine the run is on: the Chromium the pinned Playwright wants, or the newest build
 * installed beside it where the wanted one is missing, and whether `CI` is set.
 */
export const browserTestsConfigOf = Effect.fn('browserTestsConfigOf')(function* (options: BrowserTestsOptions) {
  const executable = yield* installedChromium(chromium.executablePath());
  const isCI = yield* Config.Boolean('CI').pipe(Config.withDefault(false));

  return browserTestsConfig(options, {
    executable,
    isCI,
  });
});

/**
 * The Playwright configuration of a run of browser tests, for a configuration file to export:
 * `export default await defineBrowserTests({ url: 'http://localhost:8787', start: { command: 'wrangler dev' } })`.
 * Playwright loads the file outside any Effect runtime, so the configuration is a promise.
 */
export const defineBrowserTests = (options: BrowserTestsOptions) => {
  return browserTestsConfigOf(options).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);
};
