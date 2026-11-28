import { AxeBuilder } from '@axe-core/playwright';
import { NodePath, NodeServices } from '@effect/platform-node';
import { test as base, expect, type Page, type PageScreenshotOptions } from '@playwright/test';
import { Array, Config, Duration, Effect, Function, Inspectable, ManagedRuntime, Option, Path, Predicate } from 'effect';

import { BASELINE_FOLDER_VARIABLE, CAPTURE_FOLDER_VARIABLE, SPEC_OUTPUT_VARIABLE } from '#src/browser/spec-environment.ts';
import { attempt, gzippedSize, writeCapturedPage } from '#src/capture/capture-files.ts';
import { CAPTURE_VIEWPORTS, MEASURE_VIEWPORT, MEASURED_LOADS } from '#src/capture/capture-viewports.ts';
import { CapturedCheckSchema, CapturedInteractionSchema, CapturedLoadSchema } from '#src/capture/captured-page.ts';
import { assetPaths, decodeObservedPerformance, interactionToNextPaint, loadVitals, medianVitals } from '#src/capture/observed-performance.ts';
import { axeProblems, SCREENSHOT_TOLERANCE, screenshotProblem, WCAG_22_AA } from '#src/capture/page-checks.ts';
import { OBSERVED_MARK_PREFIX, pageNow, readPerformance } from '#src/specs/capture/in-page.ts';
import { settlePageImages } from '#src/specs/capture/page-images.ts';
import { preparePage } from '#src/specs/capture/prepare-page.ts';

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
const CAPTURE_FOLDER = Effect.runSync(Config.option(Config.String(CAPTURE_FOLDER_VARIABLE)));

/**
 * Whether the spec checks its pages against the baseline (`verify`, which sets the baseline folder for Playwright's
 * `toHaveScreenshot`) instead of writing their screenshots.
 */
const VERIFYING = Option.isSome(Effect.runSync(Config.option(Config.String(BASELINE_FOLDER_VARIABLE))));

/**
 * How every screenshot is taken: of the full page, with animations at their end and without the caret.
 */
const SCREENSHOT_OPTIONS: Pick<PageScreenshotOptions, 'animations' | 'caret' | 'fullPage'> = {
  animations: 'disabled',
  caret: 'hide',
  fullPage: true,
};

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
 * Where a capture records: the page, the state of its spec and the Site's origin.
 */
interface CaptureTarget {
  readonly origin: string;
  readonly page: Page;
  readonly state: string;
}

/**
 * Writes the page's screenshot at the current width into the capture folder as `<page>.<width>.png`.
 */
const writeScreenshot = (page: Page, name: string, width: number) => {
  const folder = Option.getOrThrow(CAPTURE_FOLDER);

  return attempt(`screenshot ${name} at ${width} px`, () => {
    return page.screenshot({
      ...SCREENSHOT_OPTIONS,
      path: nodePath.join(folder, `${name}.${width}.png`),
    });
  });
};

/**
 * How the page's screenshot at the current width differs from the baseline `<state>/<page>.<width>.png`, none when it
 * matches: Playwright retakes it until two shots agree before comparing, and keeps the expected, actual and diff
 * images among the run's artifacts.
 */
const screenshotDifference = (page: Page, name: string, width: number) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return Option.match(Option.liftPredicate(cause, Predicate.isError), {
        onNone: () => {
          return Inspectable.toStringUnknown(cause);
        },
        onSome: Function.identity,
      });
    },
    try: () => {
      return expect(page).toHaveScreenshot([`${name}.${width}.png`], {
        ...SCREENSHOT_OPTIONS,
        maxDiffPixelRatio: SCREENSHOT_TOLERANCE,
      });
    },
  }).pipe(
    Effect.match({
      onFailure: (thrown) => {
        return [screenshotProblem(thrown)];
      },
      onSuccess: (): readonly string[] => {
        return [];
      },
    }),
  );
};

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
 * Checks the page at the current width, `<state>/<page>.<width>`: compares its screenshot with the baseline and runs
 * axe on it, and writes what failed into the run's measurements.
 */
const checkPage = Effect.fnUntraced(function* ({ page, state }: CaptureTarget, name: string, width: number) {
  const difference = yield* screenshotDifference(page, `${state}/${name}`, width);
  const violations = yield* accessibilityProblems(page);

  yield* writeCapturedPage(
    OUTPUT,
    CapturedCheckSchema.make({
      name: `${state}/${name}.${width}`,
      problems: [...difference, ...violations],
    }),
  );
});

/**
 * Takes the page at every capture width and restores the viewport it is measured at: writes its full-page screenshot
 * (`capture`), or checks it against the baseline and axe (`verify`).
 */
const takeScreenshots = async (target: CaptureTarget, name: string) => {
  const { page } = target;

  await run(
    Effect.forEach(
      CAPTURE_VIEWPORTS,
      (viewport) => {
        return Effect.gen(function* () {
          yield* attempt(`resize ${name} to ${viewport.width} px`, async () => {
            await page.setViewportSize(viewport);
            await page.waitForTimeout(Duration.toMillis(RESIZE_TIME));
          });
          yield* settlePageImages(page);
          yield* VERIFYING ? checkPage(target, name, viewport.width) : writeScreenshot(page, name, viewport.width);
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
const captureLoad = (target: CaptureTarget): Capture['load'] => {
  const { origin, page, state } = target;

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
    await takeScreenshots(target, name);
  };
};

/**
 * `Capture.interaction` for a target.
 */
const captureInteraction = (target: CaptureTarget): Capture['interaction'] => {
  const { page, state } = target;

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
