import { expect, type Page, type PageScreenshotOptions } from '@playwright/test';
import { Array, Effect, Function, Inspectable, Option, Predicate, Schema } from 'effect';

import { attempt } from '#src/features/capture/api/capture-files.ts';
import { keepUnchanged, recordText, textDifference, textUnchanged } from '#src/features/capture/api/keep-unchanged.ts';
import { BASELINE_FOLDER, CAPTURE_FOLDER, REFERENCE_FOLDER } from '#src/features/capture/api/specs/capture-environment.ts';
import { withFixedAtPageEnd } from '#src/features/capture/api/specs/fixed-elements.ts';
import { readPageText } from '#src/features/capture/api/specs/in-page.ts';
import { nodePath } from '#src/features/capture/api/specs/node-runtime.ts';
import { SCREENSHOT_TOLERANCE, screenshotProblem } from '#src/features/capture/model/page-checks.ts';

/**
 * How every screenshot is taken: of the full page, with animations at their end and without the caret.
 */
const SCREENSHOT_OPTIONS: Pick<PageScreenshotOptions, 'animations' | 'caret' | 'fullPage'> = {
  animations: 'disabled',
  caret: 'hide',
  fullPage: true,
};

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
  }).pipe(withFixedAtPageEnd(page));
};

/**
 * How the page's screenshot at the current width differs from the baseline `<state>/<page>.<width>.png`, none when it
 * matches: Playwright retakes it until two shots agree before comparing, and keeps the expected, actual and diff
 * images among the run's artifacts.
 */
export const screenshotDifference = (page: Page, name: string, width: number) => {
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
      onSuccess: Function.constant([]),
    }),
    withFixedAtPageEnd(page),
  );
};

/**
 * The page a screenshot is of and the state of its spec.
 */
interface ScreenshotTarget {
  readonly page: Page;
  readonly state: string;
}

/**
 * Reads what `readPageText` returned from the page.
 */
const decodePageText = Schema.decodeUnknownEffect(Schema.String);

/**
 * The text the page shows now, which is recorded beside each screenshot as `<page>.<width>.txt`.
 */
const shownText = Effect.fnUntraced(function* (page: Page) {
  const text = yield* attempt('read the text of the page', () => {
    return page.evaluate(readPageText);
  });

  return yield* decodePageText(text);
});

/**
 * The screenshot `<page>.<width>.png` and the record of its text `<page>.<width>.txt` in a folder.
 */
const screenshotFiles = (folder: string, name: string, width: number) => {
  return {
    record: nodePath.join(folder, `${name}.${width}.txt`),
    screenshot: nodePath.join(folder, `${name}.${width}.png`),
  };
};

/**
 * How the text the page shows at the current width differs from the one recorded with the baseline screenshot
 * `<state>/<page>.<width>.png`, as `<state>/<page>.<width>.txt`: none when it is the same.
 */
export const recordedTextDifference = Effect.fnUntraced(function* ({ page, state }: ScreenshotTarget, name: string, width: number) {
  const baseline = Option.getOrThrow(BASELINE_FOLDER);

  const text = yield* shownText(page);

  return yield* textDifference(screenshotFiles(nodePath.join(baseline, state), name, width), text);
});

/**
 * Writes the page's screenshot at the current width, unless the baseline holds one the page still matches and whose
 * text, recorded with it, is the text the page shows, which it keeps. The text is recorded beside the screenshot either
 * way, sealed to it.
 */
export const takeScreenshot = Effect.fnUntraced(function* ({ page, state }: ScreenshotTarget, name: string, width: number) {
  const captured = screenshotFiles(Option.getOrThrow(CAPTURE_FOLDER), name, width);
  const take = Effect.asVoid(writeScreenshot(page, name, width));
  const text = yield* shownText(page);

  yield* Option.match(REFERENCE_FOLDER, {
    onNone: Function.constant(take),
    onSome: (reference) => {
      const baseline = screenshotFiles(nodePath.join(reference, state), name, width);

      return keepUnchanged({
        baseline: baseline.screenshot,
        captured: captured.screenshot,
        matches: Effect.all([screenshotDifference(page, `${state}/${name}`, width).pipe(Effect.map(Array.isReadonlyArrayEmpty)), textUnchanged(baseline, text)], {
          concurrency: 1,
        }).pipe(Effect.map(Array.every(Function.identity))),
        take,
      });
    },
  });

  yield* recordText(captured, text);
});
