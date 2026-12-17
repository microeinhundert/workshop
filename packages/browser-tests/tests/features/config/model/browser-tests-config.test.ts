import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Struct } from 'effect';

import { browserTestsConfig, DEFAULT_OUTPUT, DEFAULT_SPECS, DEFAULT_TOLERANCE } from '#src/features/config/model/browser-tests-config.ts';

/**
 * A run outside CI on Playwright's own Chromium.
 */
const LOCAL = {
  executable: Option.none<string>(),
  isCI: false,
};

/**
 * A run on CI with a Chromium installed beside the wanted one.
 */
const ON_CI = {
  executable: Option.some('/opt/chromium/chrome'),
  isCI: true,
};

/**
 * The tested URL of these cases.
 */
const URL = 'http://localhost:8787';

describe('browserTestsConfig', () => {
  it('tests the specs of the default folder at a phone, a tablet and a laptop width, without a server or baselines', () => {
    const config = browserTestsConfig(
      {
        url: URL,
      },
      LOCAL,
    );

    assert.strictEqual(config.testDir, DEFAULT_SPECS);
    assert.strictEqual(config.outputDir, `${DEFAULT_OUTPUT}/artifacts`);
    assert.deepStrictEqual(
      pipe(
        config.projects,
        Option.fromNullishOr,
        Option.getOrThrow,
        Array.map((project) => {
          return [project.name, project.use?.viewport];
        }),
      ),
      [
        ['390px', { height: 900, width: 390 }],
        ['768px', { height: 900, width: 768 }],
        ['1280px', { height: 900, width: 1280 }],
      ],
    );
    assert.isUndefined(config.webServer);
    assert.isUndefined(config.snapshotPathTemplate);
    assert.isFalse(config.forbidOnly);
    assert.strictEqual(config.expect?.toHaveScreenshot?.maxDiffPixelRatio, DEFAULT_TOLERANCE);
    assert.deepInclude(config.use, {
      accessibility: {},
      baseURL: URL,
      ignoredProblems: [],
      launchOptions: {},
      shouldCompareScreenshots: false,
    });
    assert.notProperty(config.use, 'extraHTTPHeaders');
    assert.notProperty(config.use, 'storageState');
  });

  it('writes the report and the artifacts into the output folder', () => {
    const config = browserTestsConfig(
      {
        output: '/tmp/results',
        url: URL,
      },
      LOCAL,
    );

    assert.strictEqual(config.outputDir, '/tmp/results/artifacts');
    assert.deepStrictEqual(config.reporter, [['list'], ['html', { open: 'never', outputFolder: '/tmp/results/report' }]]);
  });

  it('starts the server of a start command and waits for the tested URL, reusing a running one outside CI', () => {
    const config = browserTestsConfig(
      {
        start: {
          command: 'npx wrangler dev',
        },
        url: URL,
      },
      LOCAL,
    );

    assert.deepStrictEqual(config.webServer, {
      command: 'npx wrangler dev',
      reuseExistingServer: true,
      url: URL,
    });
  });

  it('runs the start command in its folder, waits for its ready URL within its time limit, and starts it afresh on CI', () => {
    const config = browserTestsConfig(
      {
        start: {
          command: 'npm run dev',
          cwd: '/srv/site',
          readyUrl: `${URL}/health`,
          timeoutSeconds: 90,
        },
        url: URL,
      },
      ON_CI,
    );

    assert.deepStrictEqual(config.webServer, {
      command: 'npm run dev',
      cwd: '/srv/site',
      reuseExistingServer: false,
      timeout: 90_000,
      url: `${URL}/health`,
    });
    assert.isTrue(config.forbidOnly);
    assert.deepStrictEqual(config.use?.launchOptions, {
      executablePath: '/opt/chromium/chrome',
    });
  });

  it('compares screenshots with the baselines of each platform and width, within the tolerance', () => {
    const config = browserTestsConfig(
      {
        screenshots: {
          baselines: '/srv/baselines',
          tolerance: 0.02,
        },
        url: URL,
        viewports: [1024],
      },
      LOCAL,
    );

    assert.strictEqual(config.snapshotPathTemplate, '/srv/baselines/{platform}/{projectName}/{arg}{ext}');
    assert.strictEqual(config.expect?.toHaveScreenshot?.maxDiffPixelRatio, 0.02);
    assert.strictEqual(config.use?.shouldCompareScreenshots, true);
    assert.deepStrictEqual(pipe(config.projects, Option.fromNullishOr, Option.getOrThrow, Array.map(Struct.get('name'))), ['1024px']);
  });

  it('passes the headers, the sign-in, the axe options and the ignored problems to every test', () => {
    const config = browserTestsConfig(
      {
        accessibility: {
          skippedRules: ['color-contrast'],
        },
        headers: {
          authorization: 'Bearer token',
        },
        ignoredProblems: ['favicon.ico'],
        specs: 'browser',
        storageState: 'signed-in.json',
        url: URL,
      },
      LOCAL,
    );

    assert.strictEqual(config.testDir, 'browser');
    assert.deepInclude(config.use, {
      accessibility: {
        skippedRules: ['color-contrast'],
      },
      extraHTTPHeaders: {
        authorization: 'Bearer token',
      },
      ignoredProblems: ['favicon.ico'],
      storageState: 'signed-in.json',
    });
  });
});
