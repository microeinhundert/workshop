import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { BROWSER_CASE_TIMEOUT, scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Array, Effect, Layer, pipe, String, Tuple } from 'effect';
import sharp from 'sharp';

import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { frameIntervals } from '#src/features/reference/lib/frame-times.ts';
import { openedReferencePage } from '#src/features/reference/lib/patched-page.ts';
import { ReferencePageFailed } from '#src/features/reference/model/reference-failures.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { FAILING_PAGE, referenceStageRoot } from '#tests/helpers/reference-fixtures.ts';

/**
 * How the failure of a page that fails before its hook runs begins, before the browser's own text.
 */
const FAILED_BEFORE_HOOK = 'The reference page failed before its hook ran: ';

/**
 * A small viewport, enough for a screenshot to show the page's colour.
 */
const RESOLUTION = {
  height: 90,
  width: 160,
};

/**
 * Opens the patched copy of the given page through the adapter in the CI's headless Chromium, which the test's scope
 * closes.
 */
const openedPage = Effect.fnUntraced(function* (page?: string) {
  const root = yield* referenceStageRoot(page);
  const browser = yield* scopedBrowser;

  const browserLayer = ReferenceBrowser.layerFrom(() => {
    return Effect.succeed(browser);
  });

  const opened = yield* openedReferencePage({
    headed: false,
    resolution: RESOLUTION,
    uncapped: false,
  }).pipe(provideBuilt(Layer.merge(StageProject.layerAt(root), browserLayer)));

  return opened.page;
});

/**
 * The colour of the top left pixel of a PNG, as red, green and blue.
 */
const firstPixel = Effect.fnUntraced(function* (png: Uint8Array) {
  const raw = yield* Effect.promise(() => {
    return sharp(png).removeAlpha().raw().toBuffer();
  });

  return Tuple.make(raw[0], raw[1], raw[2]);
});

// The live clock, for Playwright's own waits.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The reference browser', (it) => {
  it.effect(
    'opens the patched page with the hook ready and the page’s loop frozen, and reports the browser and the renderer',
    () => {
      return Effect.gen(function* () {
        const page = yield* openedPage();

        assert.strictEqual(page.renderer, 'Stand-in renderer');
        assert.match(page.browser, /^\d+\.\d+/u);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'draws a view at a time of the score with the dust’s drift of the first pass, and a screenshot shows it at the size asked',
    () => {
      return Effect.gen(function* () {
        const page = yield* openedPage();

        // Hall (index 6) at the main look of act 0: airTime = ((2.109375 - 2.8) mod 90) = 89.309375.
        yield* page.frame(6, 2.109375);

        const png = yield* page.screenshot;
        const pixel = yield* firstPixel(png);

        const metadata = yield* Effect.promise(() => {
          return sharp(png).metadata();
        });

        assert.deepStrictEqual([metadata.width, metadata.height], [160, 90]);
        assert.deepStrictEqual(pixel, [180, 89, 2]);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'runs the page’s loop for the benchmark and answers the animation frames’ timestamps after the warm-up',
    () => {
      return Effect.gen(function* () {
        const page = yield* openedPage();

        const timestamps = yield* page.bench({
          from: 2.8,
          seconds: 0.3,
          view: 1,
          warmup: 0.1,
        });

        assert.isAbove(Array.length(timestamps), 3);
        assert.isTrue(
          Array.every(frameIntervals(timestamps), (interval) => {
            return interval > 0;
          }),
        );
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'fails with ReferencePageFailed, quoting the page’s error, where the page fails before its hook runs',
    () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(openedPage(FAILING_PAGE));

        const said = pipe(failure.message, String.slice(FAILED_BEFORE_HOOK.length));

        deepStrictEqual(
          failure,
          ReferencePageFailed.make({
            message: String.concat(FAILED_BEFORE_HOOK, said),
          }),
        );

        // Chromium words what follows the colon, the thrown error as it reports it; the test holds the page's message.
        assert.include(said, 'the scene could not be built');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
