import { AxeBuilder } from '@axe-core/playwright';
import { gzippedSize } from '@microeinhundert/effect-kit';
import { test as base, type Browser, expect, type Page } from '@playwright/test';
import { Array, Duration, Effect, Function, MutableRef } from 'effect';

import { attempt, writeCapturedPage } from '#src/features/capture/api/capture-files.ts';
import { recordBundleModules } from '#src/features/capture/api/specs/bundle-module-sizes.ts';
import { OUTPUT, PAGES, VERIFYING } from '#src/features/capture/api/specs/capture-environment.ts';
import { OBSERVED_MARK_PREFIX, pageNow, readPerformance } from '#src/features/capture/api/specs/in-page.ts';
import { nodePath, run, RUNTIME } from '#src/features/capture/api/specs/node-runtime.ts';
import { settlePageImages } from '#src/features/capture/api/specs/page-images.ts';
import { recordedTextDifference, screenshotDifference, takeScreenshot } from '#src/features/capture/api/specs/page-screenshots.ts';
import { preparePage } from '#src/features/capture/api/specs/prepare-page.ts';
import { steppedBy } from '#src/features/capture/api/specs/stepped.ts';
import { CAPTURE_TIMEOUT, CAPTURE_VIEWPORTS, MEASURE_VIEWPORT, MEASURED_LOADS, RESIZE_TIME, SETTLE_TIME } from '#src/features/capture/model/capture-viewports.ts';
import { CapturedCheckSchema, CapturedInteractionSchema, CapturedLoadSchema } from '#src/features/capture/model/captured-page.ts';
import { assetPaths, buildHash, decodeObservedPerformance, interactionToNextPaint, loadVitals, medianVitals } from '#src/features/capture/model/observed-performance.ts';
import { axeProblems, WCAG_22_AA } from '#src/features/capture/model/page-checks.ts';
import { isSelectedPage } from '#src/features/capture/model/state-selection.ts';

/**
 * What a capture spec does with the page.
 */
interface Capture {
  /**
   * Records the state the last action left the page in as `name`: runs `act`, then measures the Interaction to Next
   * Paint it took and takes the screenshots (or checks them, under `verify`).
   */
  readonly interaction: (name: string, act: () => Promise<void>) => Promise<void>;
  /**
   * Records the page at `path` as `name`: loads it as a first visit three times for the median of its Web Vitals,
   * measures the scripts and stylesheets it loaded and takes the screenshots of the last load (or checks them, under
   * `verify`).
   */
  readonly load: (name: string, path: string) => Promise<void>;
}

/**
 * Runs an Effect of the capture as a step of the test (`steppedBy`, with Playwright's `test.step` and the capture
 * runtime's `run`).
 */
const stepped = steppedBy((title, body) => {
  return base.step(title, body);
}, run);

/**
 * Waits until the page is loaded and the time to settle is over.
 */
const settle = async (page: Page) => {
  await page.waitForLoadState('load');
  await page.waitForTimeout(Duration.toMillis(SETTLE_TIME));
};

/**
 * What the page observed of itself so far, as an Effect.
 */
const observe = (page: Page) => {
  return Effect.flatMap(
    attempt('read the page performance', () => {
      return page.evaluate(readPerformance, OBSERVED_MARK_PREFIX);
    }),
    decodeObservedPerformance,
  );
};

/**
 * What the page observed of itself so far.
 */
const observed = (page: Page) => {
  return run(observe(page));
};

/**
 * Where a capture records: the page, the state of its spec and the Site's origin.
 */
interface CaptureTarget {
  readonly origin: string;
  readonly page: Page;
  readonly state: string;
}

/**
 * The WCAG 2.2 AA violations axe finds on the page as it is.
 */
const accessibilityProblems = (page: Page) => {
  return Effect.map(
    attempt('run axe', () => {
      return new AxeBuilder({
        page,
      })
        .withTags(WCAG_22_AA)
        .analyze();
    }),
    (results) => {
      return axeProblems(results.violations);
    },
  );
};

/**
 * Checks the page at the current width, `<state>/<page>.<width>`: compares its screenshot and its text with the baseline and runs
 * axe on it, and writes what failed into the run's measurements.
 */
const checkPage = Effect.fnUntraced(function* (target: CaptureTarget, name: string, width: number) {
  const { page, state } = target;
  const difference = yield* screenshotDifference(page, `${state}/${name}`, width);
  const textProblems = yield* recordedTextDifference(target, name, width);
  const violations = yield* accessibilityProblems(page);

  yield* writeCapturedPage(
    OUTPUT,
    CapturedCheckSchema.make({
      name: `${state}/${name}.${width}`,
      problems: [...difference, ...textProblems, ...violations],
    }),
  );
});

/**
 * Takes the page at every capture width and restores the viewport it is measured at: writes its full-page screenshot
 * (`capture`), or checks it against the baseline and axe (`verify`).
 */
const takeScreenshots = async (target: CaptureTarget, name: string) => {
  const { page } = target;

  await Array.reduce(CAPTURE_VIEWPORTS, Promise.resolve(), async (previous, viewport) => {
    await previous;
    await base.step(`screenshot ${name} at ${viewport.width} px`, async () => {
      await stepped(
        `resize ${name} to ${viewport.width} px`,
        attempt(`resize ${name} to ${viewport.width} px`, async () => {
          await page.setViewportSize(viewport);
          await page.waitForTimeout(Duration.toMillis(RESIZE_TIME));
        }),
      );
      await stepped(`settle the images of ${name} at ${viewport.width} px`, settlePageImages(page));
      await stepped(`${VERIFYING ? 'check' : 'take'} the screenshot of ${name} at ${viewport.width} px`, VERIFYING ? checkPage(target, name, viewport.width) : takeScreenshot(target, name, viewport.width));
    });
  });

  await page.setViewportSize(MEASURE_VIEWPORT);
};

/**
 * The scripts and stylesheets the page loaded from the Site, each with its size as sent and gzipped.
 */
const loadedAssets = async (page: Page, origin: string) => {
  const paths = assetPaths(await observed(page), origin);

  return await run(
    Effect.forEach(
      paths,
      (assetPath) => {
        return Effect.flatMap(
          attempt(`load ${assetPath}`, async () => {
            return new Uint8Array(await (await page.request.get(assetPath)).body());
          }),
          (body) => {
            return Effect.map(gzippedSize(body), (gzipBytes) => {
              return {
                bytes: body.byteLength,
                gzipBytes,
                path: assetPath,
              };
            });
          },
        );
      },
      {
        concurrency: 1,
      },
    ),
  );
};

/**
 * Loads a page as a first visit, waits for it to settle and returns the Web Vitals of the load.
 */
const measureLoad = Effect.fnUntraced(function* (page: Page, path: string) {
  yield* attempt(`load ${path}`, async () => {
    await page.goto(path);
    await settle(page);
  });

  const performance = yield* observe(page);

  return loadVitals(performance);
});

/**
 * Loads a page as many times as its Web Vitals are measured, one load after the other.
 */
const measureLoads = (page: Page, path: string) => {
  return Effect.forEach(
    Array.makeBy(MEASURED_LOADS, Function.constant(path)),
    (address) => {
      return measureLoad(page, address);
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * `Capture.load` for a target.
 */
const captureLoad = (target: CaptureTarget): Capture['load'] => {
  const { origin, page, state } = target;

  return async (name, path) => {
    if (!isSelectedPage(PAGES, name)) {
      await base.step(`visit ${path}, not recorded`, async () => {
        await page.goto(path);
        await settle(page);
      });

      return;
    }

    const loads = await stepped(`load ${path} ${MEASURED_LOADS} times and settle`, measureLoads(page, path));

    const assets = await base.step(`measure the scripts and stylesheets of ${name}`, () => {
      return loadedAssets(page, origin);
    });

    await run(
      writeCapturedPage(
        OUTPUT,
        CapturedLoadSchema.make({
          assets,
          build: buildHash(await observed(page), origin),
          name: `${state}/${name}`,
          path,
          vitals: medianVitals(loads),
        }),
      ),
    );
    await stepped(`read the module sizes of ${name}`, recordBundleModules(page, state));
    await takeScreenshots(target, name);
  };
};

/**
 * `Capture.interaction` for a target.
 */
const captureInteraction = (target: CaptureTarget): Capture['interaction'] => {
  const { page, state } = target;

  return async (name, act) => {
    if (!isSelectedPage(PAGES, name)) {
      await base.step(`act on ${name}, not recorded`, act);
      await base.step(`settle ${name}`, () => {
        return settle(page);
      });

      return;
    }

    const since = await page.evaluate(pageNow);

    await base.step(`act on ${name}`, act);
    await base.step(`settle ${name}`, () => {
      return settle(page);
    });

    const inp = interactionToNextPaint(await observed(page), since);

    await run(
      writeCapturedPage(
        OUTPUT,
        CapturedInteractionSchema.make({
          inp,
          name: `${state}/${name}`,
        }),
      ),
    );
    await takeScreenshots(target, name);
  };
};

/**
 * The state of a capture spec, named after its file `<state>.spec.ts`.
 */
const stateOf = (file: string) => {
  return nodePath.basename(file, '.spec.ts');
};

/**
 * Playwright's `test` for capture specs: `capture` records the pages and states of the spec's state, each named
 * `<state>/<page>`, into the screenshots folder and the run's measurements.
 */
export const test = base.extend<
  {
    readonly capture: Capture;
  },
  {
    readonly runtime: Browser;
  }
>({
  capture: async ({ baseURL, page }, use, testInfo) => {
    const target: CaptureTarget = {
      origin: baseURL ?? '',
      page,
      state: stateOf(testInfo.file),
    };

    testInfo.setTimeout(Duration.toMillis(CAPTURE_TIMEOUT));
    const errors = await preparePage(page);
    await use({
      interaction: captureInteraction(target),
      load: captureLoad(target),
    });
    expect(MutableRef.get(errors), 'The page logs no error while it hydrates and runs').toStrictEqual([]);
  },
  runtime: [
    async ({ browser }, use) => {
      await use(browser);
      await RUNTIME.dispose();
    },
    {
      auto: true,
      scope: 'worker',
    },
  ],
});

/**
 * The options every capture spec runs with (`test.use(CAPTURE_OPTIONS)`): without a recording, which would cost the
 * page time, and with reduced motion, so a screenshot shows the end of every transition.
 */
export const CAPTURE_OPTIONS: Parameters<typeof test.use>[0] = {
  reducedMotion: 'reduce',
  video: 'off',
};
