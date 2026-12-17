import { executableOptions } from '@microeinhundert/test-kit/browsers';
import type { PlaywrightTestConfig } from '@playwright/test';
import { Array, type Option, Predicate, Struct, Tuple } from 'effect';

import type { BrowserTestOptions } from '#src/features/checks/model/test-options.ts';
import type { BrowserTestsOptions, ScreenshotOptions, StartCommand } from '#src/features/config/model/browser-tests-options.ts';

/**
 * The viewport widths a run tests where its options name none: a phone, a tablet and a laptop.
 */
export const DEFAULT_VIEWPORTS = Tuple.make(390, 768, 1280);

/**
 * The height of every viewport; a full-page screenshot takes the whole page whatever it is.
 */
const VIEWPORT_HEIGHT = 900;

/**
 * The share of a screenshot's pixels that may differ from its baseline where the options name none: enough for the
 * anti-aliasing of text to differ, not for a moved element.
 */
export const DEFAULT_TOLERANCE = 0.005;

/**
 * The folder of the specs where the options name none, relative to the configuration file.
 */
export const DEFAULT_SPECS = 'specs';

/**
 * The folder of the results where the options name none, relative to the configuration file.
 */
export const DEFAULT_OUTPUT = 'browser-tests-results';

/**
 * What a configuration depends on beyond its options: the Chromium executable `installedChromium` chose (none for
 * Playwright's own), and whether the run is on CI.
 */
export interface ConfigEnvironment {
  readonly executable: Option.Option<string>;
  readonly isCI: boolean;
}

/**
 * The configuration of a run of browser tests.
 */
export type BrowserTestsConfig = PlaywrightTestConfig<BrowserTestOptions>;

/**
 * One Chromium project per viewport width, named after it (`390px`), so a failure and a baseline say which width they
 * are of.
 */
const projectsOf = (widths: readonly number[]): NonNullable<BrowserTestsConfig['projects']> => {
  return Array.map(widths, (width) => {
    return {
      name: `${width}px`,
      use: {
        browserName: 'chromium',
        viewport: {
          height: VIEWPORT_HEIGHT,
          width,
        },
      },
    };
  });
};

/**
 * Where the screenshots are compared: `<baselines>/<platform>/<width>px/<name>.png`, since fonts render differently on
 * each platform.
 */
const snapshotsOf = (screenshots: ScreenshotOptions | undefined): Pick<BrowserTestsConfig, 'snapshotPathTemplate'> => {
  if (Predicate.isUndefined(screenshots)) {
    return {};
  }

  return {
    snapshotPathTemplate: `${screenshots.baselines}/{platform}/{projectName}/{arg}{ext}`,
  };
};

/**
 * Playwright's web server of a start command, without the folder and the time limit.
 */
type WebServer = Exclude<NonNullable<BrowserTestsConfig['webServer']>, readonly unknown[]>;

/**
 * The web server running in the start command's folder, where it names one.
 */
const withFolder = (server: WebServer, cwd: string | undefined): WebServer => {
  if (Predicate.isUndefined(cwd)) {
    return server;
  }

  return Struct.assign(server, {
    cwd,
  });
};

/**
 * The web server with the start command's time limit, where it names one.
 */
const withTimeout = (server: WebServer, timeoutSeconds: number | undefined): WebServer => {
  if (Predicate.isUndefined(timeoutSeconds)) {
    return server;
  }

  return Struct.assign(server, {
    timeout: timeoutSeconds * 1000,
  });
};

/**
 * Playwright's `webServer` for a start command: started before the tests and stopped after them, ready once its ready
 * URL (the tested URL where it names none) answers; outside CI a server already answering there is used as it is.
 */
const webServerOf = (start: StartCommand | undefined, url: string, isCI: boolean): Pick<BrowserTestsConfig, 'webServer'> => {
  if (Predicate.isUndefined(start)) {
    return {};
  }

  const server = {
    command: start.command,
    reuseExistingServer: !isCI,
    url: start.readyUrl ?? url,
  };

  return {
    webServer: withTimeout(withFolder(server, start.cwd), start.timeoutSeconds),
  };
};

/**
 * The request options of every test: the headers of the options, where they name any.
 */
const headersOf = (headers: BrowserTestsOptions['headers']) => {
  if (Predicate.isUndefined(headers)) {
    return {};
  }

  return {
    extraHTTPHeaders: headers,
  };
};

/**
 * The stored sign-in every test starts with, where the options name one.
 */
const storageStateOf = (storageState: string | undefined) => {
  if (Predicate.isUndefined(storageState)) {
    return {};
  }

  return {
    storageState,
  };
};

/**
 * A list on the terminal and an HTML report in the results folder, never opened.
 */
const reportersOf = (output: string): NonNullable<BrowserTestsConfig['reporter']> => {
  return [
    ['list'],
    [
      'html',
      {
        open: 'never',
        outputFolder: `${output}/report`,
      },
    ],
  ];
};

/**
 * What every test uses: the tested URL with reduced motion, the executable `installedChromium` chose, a trace and a
 * screenshot of each failure, and the options of browser tests.
 */
const useOf = (options: BrowserTestsOptions, environment: ConfigEnvironment): NonNullable<BrowserTestsConfig['use']> => {
  return {
    accessibility: options.accessibility ?? {},
    baseURL: options.url,
    contextOptions: {
      reducedMotion: 'reduce',
    },
    ignoredProblems: options.ignoredProblems ?? [],
    launchOptions: executableOptions(environment.executable),
    screenshot: 'only-on-failure',
    shouldCompareScreenshots: Predicate.isNotUndefined(options.screenshots),
    trace: 'retain-on-failure',
    ...headersOf(options.headers),
    ...storageStateOf(options.storageState),
  };
};

/**
 * The Playwright configuration of a run of browser tests: the specs of its folder in Chromium at each viewport width,
 * against its URL and the server its start command runs, with reduced motion, a trace and a screenshot of each
 * failure, a list on the terminal and an HTML report in the results folder, `test.only` refused on CI, and the
 * screenshots compared with the baselines within the tolerance.
 */
export const browserTestsConfig = (options: BrowserTestsOptions, environment: ConfigEnvironment): BrowserTestsConfig => {
  const output = options.output ?? DEFAULT_OUTPUT;

  return {
    expect: {
      toHaveScreenshot: {
        animations: 'disabled',
        caret: 'hide',
        maxDiffPixelRatio: options.screenshots?.tolerance ?? DEFAULT_TOLERANCE,
      },
    },
    forbidOnly: environment.isCI,
    outputDir: `${output}/artifacts`,
    projects: projectsOf(options.viewports ?? DEFAULT_VIEWPORTS),
    reporter: reportersOf(output),
    testDir: options.specs ?? DEFAULT_SPECS,
    testMatch: '**/*.spec.ts',
    use: useOf(options, environment),
    ...snapshotsOf(options.screenshots),
    ...webServerOf(options.start, options.url, environment.isCI),
  };
};
