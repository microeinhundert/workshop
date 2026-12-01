import { expect, type Page, type PageScreenshotOptions } from '@playwright/test';
import { Array, Effect, Function, Inspectable, Option, Predicate } from 'effect';

import { attempt } from '#src/features/capture/api/capture-files.ts';
import { keepUnchanged } from '#src/features/capture/api/keep-unchanged.ts';
import { CAPTURE_FOLDER, REFERENCE_FOLDER } from '#src/features/capture/api/specs/capture-environment.ts';
import { withFixedAtPageEnd } from '#src/features/capture/api/specs/fixed-elements.ts';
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
 * Writes the page's screenshot at the current width, unless the baseline holds one the page still matches, which it
 * keeps.
 */
export const takeScreenshot = ({ page, state }: ScreenshotTarget, name: string, width: number) => {
  const file = `${name}.${width}.png`;
  const take = Effect.asVoid(writeScreenshot(page, name, width));

  return Option.match(REFERENCE_FOLDER, {
    onNone: Function.constant(take),
    onSome: (reference) => {
      return keepUnchanged({
        baseline: nodePath.join(reference, state, file),
        captured: nodePath.join(Option.getOrThrow(CAPTURE_FOLDER), file),
        matches: screenshotDifference(page, `${state}/${name}`, width).pipe(Effect.map(Array.isReadonlyArrayEmpty)),
        take,
      });
    },
  });
};
