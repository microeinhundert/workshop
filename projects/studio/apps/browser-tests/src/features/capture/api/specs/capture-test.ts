import { analyzedPage } from '@microeinhundert/test-kit/features/accessibility/lib/analyzed-page.ts';
import { axeProblems } from '@microeinhundert/test-kit/features/accessibility/lib/axe-problems.ts';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { Array, Duration, Effect, MutableRef, Option } from 'effect';

import { attempt, writeCapturedPage } from '#src/features/capture/api/capture-files.ts';
import { OUTPUT, PAGES, VERIFYING } from '#src/features/capture/api/specs/capture-environment.ts';
import { readResources } from '#src/features/capture/api/specs/in-page.ts';
import { nodePath, run, RUNTIME } from '#src/features/capture/api/specs/node-runtime.ts';
import { settlePageImages } from '#src/features/capture/api/specs/page-images.ts';
import { recordedTextDifference, screenshotDifference, takeScreenshot } from '#src/features/capture/api/specs/page-screenshots.ts';
import { preparePage } from '#src/features/capture/api/specs/prepare-page.ts';
import { steppedBy } from '#src/features/capture/api/specs/stepped.ts';
import { CAPTURE_TIMEOUT, CAPTURE_VIEWPORT, CAPTURE_VIEWPORTS, RESIZE_TIME, SETTLE_TIME } from '#src/features/capture/model/capture-viewports.ts';
import { CapturedCheckSchema, CapturedVisitSchema } from '#src/features/capture/model/captured-page.ts';
import { buildHash, decodeResourceAddresses } from '#src/features/capture/model/page-build.ts';
import { isSelectedPage } from '#src/features/capture/model/state-selection.ts';

/**
 * What a capture spec does with the page.
 */
interface Capture {
  /**
   * Records the state the last action left the page in as `name`: runs `act`, then takes the screenshots (or checks
   * them, under `verify`).
   */
  readonly interaction: (name: string, act: () => Promise<void>) => Promise<void>;
  /**
   * Records the page at `path` as `name`: loads it as a first visit, notes the build it loaded and takes its
   * screenshots (or checks them, under `verify`).
   */
  readonly load: (name: string, path: string) => Promise<void>;
}

/**
 * Runs an Effect of the capture as a step of the test (`steppedBy`, with Playwright's `test.step` and the capture
 * runtime's `run`).
 */
const stepped = steppedBy((title, body) => {
  return test.step(title, body);
}, run);

/**
 * Waits until the page is loaded and the time to settle is over.
 */
const settle = async (page: Page) => {
  await page.waitForLoadState('load');
  await page.waitForTimeout(Duration.toMillis(SETTLE_TIME));
};

/**
 * The addresses of the resources the page loaded so far.
 */
const loadedResources = (page: Page) => {
  return run(
    Effect.flatMap(
      attempt('read the resources of the page', () => {
        return page.evaluate(readResources);
      }),
      decodeResourceAddresses,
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
 * The WCAG 2.2 AA violations axe finds on the page as it is.
 */
const accessibilityProblems = (page: Page) => {
  return Effect.map(
    attempt('run axe', () => {
      return analyzedPage(page);
    }),
    (results) => {
      return axeProblems(results.violations);
    },
  );
};

/**
 * Checks the page at the current width, `<state>/<page>.<width>`: compares its screenshot and its text with the
 * baseline and runs axe on it, and writes what failed into the run's records.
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
 * Takes the page at every capture width and restores the viewport a page is loaded at: writes its full-page screenshot
 * (`capture`), or checks it against the baseline and axe (`verify`).
 */
const takeScreenshots = async (target: CaptureTarget, name: string) => {
  const { page } = target;

  await Array.reduce(CAPTURE_VIEWPORTS, Promise.resolve(), async (previous, viewport) => {
    await previous;
    await test.step(`screenshot ${name} at ${viewport.width} px`, async () => {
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

  await page.setViewportSize(CAPTURE_VIEWPORT);
};

/**
 * `Capture.load` for a target.
 */
const captureLoad = (target: CaptureTarget): Capture['load'] => {
  const { origin, page, state } = target;

  return async (name, path) => {
    if (!isSelectedPage(PAGES, name)) {
      await test.step(`visit ${path}, not recorded`, async () => {
        await page.goto(path);
        await settle(page);
      });

      return;
    }

    await stepped(
      `load ${path} and settle`,
      attempt(`load ${path}`, async () => {
        await page.goto(path);
        await settle(page);
      }),
    );

    await run(
      writeCapturedPage(
        OUTPUT,
        CapturedVisitSchema.make({
          build: buildHash(await loadedResources(page), origin),
          name: `${state}/${name}`,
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
    if (!isSelectedPage(PAGES, name)) {
      await test.step(`act on ${name}, not recorded`, act);
      await test.step(`settle ${name}`, () => {
        return settle(page);
      });

      return;
    }

    await test.step(`act on ${name}`, act);
    await test.step(`settle ${name}`, () => {
      return settle(page);
    });

    await run(
      writeCapturedPage(
        OUTPUT,
        CapturedVisitSchema.make({
          build: Option.none(),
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
 * `<state>/<page>`, into the screenshots folder and the run's records.
 */
export const captureTest = test.extend<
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
export const CAPTURE_OPTIONS: Parameters<typeof captureTest.use>[0] = {
  reducedMotion: 'reduce',
  video: 'off',
};
