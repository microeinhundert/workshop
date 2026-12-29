import { Cause, Duration, Effect } from 'effect';

import type { MediaFeatures } from '#src/shared/model/media-features.ts';
import type { WindowPart } from '#src/shared/model/window-part.ts';

declare global {
  /**
   * What Vitest leaves in the page of a test it runs in a browser, and what no other page has.
   */
  const __vitest_browser__: object | undefined;
}

declare module 'vitest/browser' {
  /**
   * The commands the tests' browser takes from a story.
   */
  interface BrowserCommands {
    /**
     * What a screen reader is given of the page of the story.
     */
    readonly accessibilityTree: () => Promise<string>;
    /**
     * Makes the browser of the tests report the media features.
     */
    readonly emulateMediaFeatures: (features: MediaFeatures) => Promise<void>;
    /**
     * A picture of a part of the story's window, as Base64 of a PNG.
     */
    readonly pictureOfPart: (part: WindowPart) => Promise<string>;
    /**
     * Says what the page does next, so that a page that never does more is found; `null` when it is done.
     */
    readonly watchPage: (step: null | string) => Promise<void>;
  }
}

/**
 * Whether the story runs as a test, in the browser Vitest drives, and not in a reader's.
 */
export const isInTestBrowser = (): boolean => {
  return typeof __vitest_browser__ !== 'undefined';
};

/**
 * The longest the browser of the tests may take to do one thing. It takes a few milliseconds on an idle machine.
 */
const LONGEST_WAIT = Duration.seconds(10);

/**
 * What a promise of the tests' browser gives, or a defect that fails the story's test: the promise's own where it is
 * rejected, or one that says what was waited for where it takes too long.
 */
export const awaited = <Value>(what: string, promise: () => Promise<Value>) => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: promise,
  }).pipe(
    Effect.catch(Effect.failCause),
    Effect.timeoutOrElse({
      duration: LONGEST_WAIT,
      orElse: () => {
        return Effect.die(new Error(`The browser of the tests had not ${what} after ${Duration.format(LONGEST_WAIT)}.`));
      },
    }),
  );
};

/**
 * Makes the browser of a story's test report the features, to the story's stylesheets
 * and its scripts alike. Only such a browser can: a reader's is their own.
 */
export const emulateInBrowser = Effect.fn('emulateInBrowser')(function* (features: MediaFeatures) {
  const { commands } = yield* awaited('loaded its commands', () => {
    return import('vitest/browser');
  });

  yield* awaited('set the media features', () => {
    return commands.emulateMediaFeatures(features);
  });
});
