import { defineBrowserCommand } from '@vitest/browser-playwright';
import { Option, pipe } from 'effect';

import type { MediaFeatures } from '#src/shared/model/media-features.ts';

/**
 * A feature as Playwright takes it: `null` leaves it to the system.
 */
const playwrightFeature = <Value extends string>(value: Value): Exclude<Value, 'system'> | null => {
  return pipe(
    value,
    Option.liftPredicate((asked): asked is Exclude<Value, 'system'> => {
      return asked !== 'system';
    }),
    Option.getOrNull,
  );
};

/**
 * Makes the tests' browser report the media features of a story, through Playwright.
 */
export const emulateMediaFeatures = defineBrowserCommand(({ page }, { colorScheme, contrast, forcedColors, motion }: MediaFeatures) => {
  return page.emulateMedia({
    colorScheme: playwrightFeature(colorScheme),
    contrast: playwrightFeature(contrast),
    forcedColors: playwrightFeature(forcedColors),
    reducedMotion: playwrightFeature(motion),
  });
});
