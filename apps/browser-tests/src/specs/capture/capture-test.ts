import { NodePath, NodeServices } from '@effect/platform-node';
import { test as base, type Page } from '@playwright/test';
import { Array, Config, Duration, Effect, ManagedRuntime, Path } from 'effect';

import { CAPTURE_FOLDER_VARIABLE, SPEC_OUTPUT_VARIABLE } from '#src/browser/spec-environment.ts';
import { attempt, gzippedSize, writeCapturedPage } from '#src/capture/capture-files.ts';
import { CAPTURE_VIEWPORTS, MEASURE_VIEWPORT, MEASURED_LOADS } from '#src/capture/capture-viewports.ts';
import { CapturedInteractionSchema, CapturedLoadSchema } from '#src/capture/captured-page.ts';
import { assetPaths, decodeObservedPerformance, interactionToNextPaint, loadVitals, medianVitals } from '#src/capture/observed-performance.ts';
import { OBSERVED_MARK_PREFIX, observePage, observePageArguments, pageNow, readPerformance, settleImages } from '#src/specs/capture/in-page.ts';

/**
 * How long a page is left after it loaded or after an interaction, so late paints, shifts and events are observed.
 */
const SETTLE_TIME = Duration.millis(1000);

/**
 * How long a page is left after it was resized, so its layout follows the new viewport.
 */
const RESIZE_TIME = Duration.millis(300);

/**
 * How long a capture spec may take: every page loads several times and is taken at every width.
 */
const CAPTURE_TIMEOUT = Duration.minutes(5);

/**
 * Folder the screenshots of the capture spec go to, set by the `capture` command.
 */
const CAPTURE_FOLDER = Effect.runSync(Config.String(CAPTURE_FOLDER_VARIABLE));

/**
 * Folder of the run's report and artifacts, where the measurement files go.
 */
const OUTPUT = Effect.runSync(Config.String(SPEC_OUTPUT_VARIABLE));

/**
 * Node's path functions, provided once.
 */
const nodePath = Effect.runSync(Effect.provide(Path.Path, NodePath.layer));

/**
 * What a capture spec does with the page.
 */
interface Capture {
  /**
   * Records the state the last action left the page in as `name`: runs `act`, then measures the Interaction to Next
   * Paint it took and takes the screenshots.
   */
  readonly interaction: (name: string, act: () => Promise<void>) => Promise<void>;
  /**
   * Records the page at `path` as `name`: loads it as a first visit three times for the median of its Web Vitals,
   * measures the scripts and stylesheets it loaded and takes the screenshots of the last load.
   */
  readonly load: (name: string, path: string) => Promise<void>;
}

/**
 * Node's services, built once for the spec's process, which ends with the spec and holds nothing to release.
 */
const RUNTIME = ManagedRuntime.make(NodeServices.layer);

/**
 * Runs an Effect of the capture with Node's services.
 */
const run = <Success, Failure>(effect: Effect.Effect<Success, Failure, NodeServices.NodeServices>) => {
  return RUNTIME.runPromise(effect);
};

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
 * Takes a full-page screenshot of the page at every capture width, named `<page>.<width>.png`, and restores the
 * viewport the page is measured at.
 */
const takeScreenshots = async (page: Page, name: string) => {
  const folder = nodePath.join(CAPTURE_FOLDER, name);

  await Effect.runPromise(
    Effect.forEach(
      CAPTURE_VIEWPORTS,
      (viewport) => {
        return attempt(`screenshot ${name} at ${viewport.width} px`, async () => {
          await page.setViewportSize(viewport);
          await page.waitForTimeout(Duration.toMillis(RESIZE_TIME));
          await page.evaluate(settleImages);
          await page.screenshot({
            animations: 'disabled',
            caret: 'hide',
            fullPage: true,
            path: `${folder}.${viewport.width}.png`,
          });
        });
      },
      {
        concurrency: 1,
        discard: true,
      },
    ),
  );

  await page.setViewportSize(MEASURE_VIEWPORT);
};

/**
 * The scripts and stylesheets the page loaded from the Site, each with its size as sent and gzipped.
 */
const loadedAssets = async (page: Page, origin: string) => {
  const paths = assetPaths(await observed(page), origin);

  return await Effect.runPromise(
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
 * Where a capture records: the page, the state of its spec and the Site's origin.
 */
interface CaptureTarget {
  readonly origin: string;
  readonly page: Page;
  readonly state: string;
}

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
    Array.makeBy(MEASURED_LOADS, () => {
      return path;
    }),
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
const captureLoad = ({ origin, page, state }: CaptureTarget): Capture['load'] => {
  return async (name, path) => {
    const loads = await run(measureLoads(page, path));
    const assets = await loadedAssets(page, origin);

    await run(
      writeCapturedPage(
        OUTPUT,
        CapturedLoadSchema.make({
          assets,
          name: `${state}/${name}`,
          path,
          vitals: medianVitals(loads),
        }),
      ),
    );
    await takeScreenshots(page, name);
  };
};

/**
 * `Capture.interaction` for a target.
 */
const captureInteraction = ({ page, state }: CaptureTarget): Capture['interaction'] => {
  return async (name, act) => {
    const since = await page.evaluate(pageNow);

    await act();
    await settle(page);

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
    await takeScreenshots(page, name);
  };
};

/**
 * Prepares the page for a capture: it loads without the browser's cache, observes its own performance from its first
 * script on and has the viewport it is measured at.
 */
const preparePage = async (page: Page) => {
  const session = await page.context().newCDPSession(page);

  await session.send('Network.setCacheDisabled', {
    cacheDisabled: true,
  });
  await page.addInitScript(observePage, observePageArguments(OBSERVED_MARK_PREFIX));
  await page.setViewportSize(MEASURE_VIEWPORT);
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
export const test = base.extend<{
  readonly capture: Capture;
}>({
  capture: async ({ baseURL, page }, use, testInfo) => {
    const target: CaptureTarget = {
      origin: baseURL ?? '',
      page,
      state: stateOf(testInfo.file),
    };

    testInfo.setTimeout(Duration.toMillis(CAPTURE_TIMEOUT));
    await preparePage(page);
    await use({
      interaction: captureInteraction(target),
      load: captureLoad(target),
    });
  },
});

/**
 * The options every capture spec runs with (`test.use(CAPTURE_OPTIONS)`): without a recording, which would cost the
 * page time, and with reduced motion, so a screenshot shows the end of every transition.
 */
export const CAPTURE_OPTIONS: Parameters<typeof test.use>[0] = {
  reducedMotion: 'reduce',
  video: 'off',
};

/**
 * The address the first element `selector` matches on the page links to, or the home page when it links nowhere.
 */
export const linkOf = async (page: Page, selector: string) => {
  return (await page.locator(selector).first().getAttribute('href')) ?? '/';
};

/**
 * Types a key into the connection page's key field in place of what it held.
 */
export const enterKey = async (page: Page, key: string) => {
  const field = page.locator('#key');

  await field.clear();
  await field.pressSequentially(key);
};
