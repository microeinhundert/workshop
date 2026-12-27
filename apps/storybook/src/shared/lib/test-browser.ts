import { Cause, Effect } from 'effect';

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
  }
}

/**
 * Whether the story runs as a test, in the browser Vitest drives, and not in a reader's.
 */
export const inTestBrowser = (): boolean => {
  return typeof __vitest_browser__ !== 'undefined';
};

/**
 * What a promise of Vitest's gives; one that is rejected is a defect, which fails the story's test as it is.
 */
export const awaited = <Value>(promise: () => Promise<Value>) => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: promise,
  }).pipe(Effect.catch(Effect.failCause));
};

/**
 * Makes the browser of a story's test report the features, to the story's stylesheets and its scripts alike. Only
 * such a browser can: a reader's is their own.
 */
export const emulateInBrowser = Effect.fn('emulateInBrowser')(function* (features: MediaFeatures) {
  const { commands } = yield* awaited(() => {
    return import('vitest/browser');
  });

  yield* awaited(() => {
    return commands.emulateMediaFeatures(features);
  });
});
