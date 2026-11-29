import type { Page } from '@playwright/test';
import { Duration, Effect, Schedule } from 'effect';

import { attempt } from '#src/features/capture/api/capture-files.ts';
import { IMAGE_MARK, readImageLoads, settleImages } from '#src/features/capture/api/specs/in-page.ts';
import { decodeImageLoads, hasFailedImage } from '#src/features/capture/model/image-loads.ts';

/**
 * How often the images are looked at again while one that failed to load is waited for.
 */
const IMAGE_POLL = Duration.millis(250);

/**
 * Longest an image that failed to load is waited for to load on one of the Site's retries.
 */
const LONGEST_IMAGE_RETRY = Duration.seconds(15);

/**
 * Whether the last load of one of the page's images failed, once every image on it is loaded and decoded.
 */
const hasFailedImageOn = Effect.fnUntraced(function* (page: Page) {
  const loads = yield* attempt('settle the images', async () => {
    await page.evaluate(settleImages);

    return await page.evaluate(readImageLoads, IMAGE_MARK);
  });

  const decoded = yield* decodeImageLoads(loads);

  return hasFailedImage(decoded);
});

/**
 * Loads and decodes every image on the page, again and again while the last load of one failed, until the Site's
 * retry loaded it or {@link LONGEST_IMAGE_RETRY} is over: a preview the Site tries again draws nothing until then, so a
 * screenshot taken earlier would show it missing in one run and loaded in the next.
 */
export const settlePageImages = (page: Page) => {
  return hasFailedImageOn(page).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(IMAGE_POLL),
      while: (hasFailed: boolean) => {
        return hasFailed;
      },
    }),
    Effect.timeoutOption(LONGEST_IMAGE_RETRY),
    Effect.asVoid,
  );
};
